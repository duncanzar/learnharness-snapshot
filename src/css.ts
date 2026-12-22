/** Collects the page's stylesheets as one self-contained block of CSS.
 * An SVG image cannot load anything, so fonts and images are written inline. */

const resources = new Map<string, Promise<string>>();
export const clearResources = (): void => resources.clear();

function remember(key: string, load: () => Promise<string>): Promise<string> {
  let pending = resources.get(key);
  if (!pending) {
    pending = load();
    resources.set(key, pending);
    pending.catch(() => resources.delete(key));
  }
  return pending;
}
async function request(url: string, signal: AbortSignal): Promise<Response> {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(`Could not load ${url} (${response.status}).`);
  return response;
}
export function readDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error ?? new Error("Could not read a file."));
    reader.readAsDataURL(blob);
  });
}
export const dataUrl = (url: string, signal: AbortSignal): Promise<string> =>
  url.startsWith("data:") ? Promise.resolve(url) : request(url, signal).then(response => response.blob()).then(readDataUrl);

// cssUrls and unescapeCss are adapted from LearnHarness Drawing Pad (AGPL-3.0-only).
function unescapeCss(value: string): string {
  return value.replace(/\\([\da-f]{1,6})(?:\r\n|[ \t\n\r\f])?|\\([\s\S])/gi, (_match, hex: string | undefined, character: string | undefined) => {
    if (!hex) return character === "\n" || character === "\r" || character === "\f" ? "" : character!;
    const code = Number.parseInt(hex, 16);
    return code === 0 || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff) ? "\ufffd" : String.fromCodePoint(code);
  });
}
/** Read URL tokens, not lookalikes inside strings or comments. */
export function cssUrls(value: string): { start: number; end: number; url: string }[] {
  const urls: { start: number; end: number; url: string }[] = [];
  const token = /\/\*[\s\S]*?\*\/|"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|(?<![\w-])url\(\s*(?:"((?:\\[\s\S]|[^"\\])*)"|'((?:\\[\s\S]|[^'\\])*)'|((?:\\[\s\S]|[^)\\"'])*?))\s*\)/gi;
  for (const match of value.matchAll(token)) {
    const url = match[1] ?? match[2] ?? match[3];
    if (url !== undefined) urls.push({ start: match.index, end: match.index + match[0].length, url: unescapeCss(url) });
  }
  return urls;
}

/** Replace each URL with its content. One that cannot be loaded is left alone. */
export async function inlineUrls(css: string, base: string, signal: AbortSignal): Promise<string> {
  const tokens = cssUrls(css).filter(token => token.url && !/^(data:|#)/.test(token.url));
  if (!tokens.length) return css;
  const loaded = await Promise.all(tokens.map(token => {
    const url = new URL(token.url, base).href;
    return remember(`data ${url}`, () => dataUrl(url, signal)).catch(() => undefined);
  }));
  let result = "", offset = 0;
  tokens.forEach((token, index) => {
    if (!loaded[index]) return;
    result += `${css.slice(offset, token.start)}url("${loaded[index]}")`;
    offset = token.end;
  });
  return result + css.slice(offset);
}

/** An image has its own idea of the pointer and color scheme. Use the page's answers. */
export function resolveMedia(css: string, matches: (query: string) => boolean): string {
  return css.replace(/\((?:prefers-[\w-]+|(?:any-)?(?:hover|pointer)|display-mode|forced-colors)\s*(?::\s*[\w-]+\s*)?\)/g,
    query => matches(query) ? "(min-width:0px)" : "(max-width:0px)");
}

/** Imported stylesheets are collected on their own, so their import lines are dropped. */
export const withoutImports = (css: string): string =>
  css.replace(/@import\s+(?:url\(\s*(?:"[^"]*"|'[^']*'|[^)]*)\s*\)|"[^"]*"|'[^']*')[^;{}]*;/gi, "");

interface Sheet { css: string; base: string }
const rulesText = (sheet: CSSStyleSheet): string => { try { return [...sheet.cssRules].map(rule => rule.cssText).join("\n"); } catch { return ""; } };

/** Prefer the source text: serialized rules lose shorthands that contain var(). */
async function sources(sheet: CSSStyleSheet, page: Document, signal: AbortSignal): Promise<Sheet[]> {
  if (sheet.disabled) return [];
  const imported: Sheet[] = [];
  try {
    for (const rule of sheet.cssRules) if (rule instanceof CSSImportRule && rule.styleSheet) imported.push(...await sources(rule.styleSheet, page, signal));
  } catch { /* A stylesheet from another site hides its rules. */ }
  const href = sheet.href;
  let css = href
    ? await remember(`text ${href}`, () => request(href, signal).then(response => response.text())).catch(() => { signal.throwIfAborted(); return rulesText(sheet); })
    : sheet.ownerNode?.textContent?.trim() || rulesText(sheet);
  css = withoutImports(css);
  if (sheet.media.mediaText) css = `@media ${sheet.media.mediaText} {\n${css}\n}`;
  return [...imported, { css, base: href ?? page.baseURI }];
}

const FONT_FACE = /@font-face\s*\{[^}]*\}/gi;
const family = (value: string): string => value.trim().replace(/^(["'])(.*)\1$/, "$2").toLowerCase();
const faceKey = (name: string, style: string, weight: string, range: string): string =>
  [family(name), style || "normal", weight || "normal", (range || "U+0-10FFFF").replace(/\s+/g, "").toUpperCase()].join("|");

function describeFace(block: string): { family: string; key: string; source: string } | undefined {
  const sheet = new CSSStyleSheet(); sheet.replaceSync(block);
  const rule = sheet.cssRules[0];
  if (!(rule instanceof CSSFontFaceRule)) return undefined;
  const read = (name: string) => rule.style.getPropertyValue(name);
  return { family: family(read("font-family")), source: /src\s*:\s*([^;}]*)/i.exec(block)?.[1] ?? "",
    key: faceKey(read("font-family"), read("font-style"), read("font-weight"), read("unicode-range")) };
}

/** Returns each stylesheet on its own, so that a mistake in one cannot spill into the next.
 * Embeds only fonts the page has already loaded; nothing on screen uses the others. */
export async function pageCss(page: Document, signal: AbortSignal): Promise<string[]> {
  await page.fonts.ready;
  const sheets = (await Promise.all([...page.styleSheets, ...page.adoptedStyleSheets].map(sheet => sources(sheet, page, signal)))).flat();
  const blocks = new Map<string, ReturnType<typeof describeFace>>();
  for (const { css } of sheets) for (const [block] of css.matchAll(FONT_FACE)) if (!blocks.has(block)) blocks.set(block, describeFace(block));
  const known = new Set([...blocks.values()].map(face => face?.key));
  const loaded = new Set<string>(), unmatched = new Set<string>();
  for (const face of page.fonts) if (face.status === "loaded") {
    const key = faceKey(face.family, face.style, face.weight, face.unicodeRange);
    // Browsers may spell a descriptor differently. Then embed the whole family.
    if (known.has(key)) loaded.add(key); else unmatched.add(family(face.family));
  }
  const fonts: string[] = [];
  const parts = await Promise.all(sheets.map(async ({ css, base }) => {
    const rest = await inlineUrls(resolveMedia(css.replace(FONT_FACE, ""), query => page.defaultView!.matchMedia(query).matches), base, signal);
    const faces = await Promise.all([...css.matchAll(FONT_FACE)].map(async ([block]) => {
      const face = blocks.get(block);
      if (!face || !(loaded.has(face.key) || unmatched.has(face.family))) return "";
      // The first format listed is the one a current browser uses.
      const first = cssUrls(face.source)[0];
      if (!first) return block;
      const source = await inlineUrls(face.source.slice(first.start, first.end), base, signal);
      fonts.push(source);
      return block.replace(/src\s*:\s*[^;}]*/i, () => `src:${face.source.slice(0, first.start)}${source}`);
    }));
    return [faces.join("\n"), rest];
  }));
  // An image starts drawing before its fonts are ready unless the page has already decoded them.
  await Promise.allSettled(fonts.map(source => new FontFace("lh-snapshot-font", source).load()));
  signal.throwIfAborted();
  return parts.flat().filter(part => part.trim());
}
