/** Copies the part of the page that is on screen into a detached document.
 *
 * The copy keeps its classes and attributes, so the page's own stylesheets lay
 * it out again inside an SVG image. Only what a stylesheet cannot express is
 * written inline: scroll positions, form values, running animations, and the
 * sizes of off-screen elements, which are kept as empty boxes.
 *
 * Everything here is synchronous. It finishes inside the click, before the host
 * can redraw the button as busy. */

interface Box { left: number; top: number; right: number; bottom: number }
/** The area an element can paint in, and the element that imposes it. */
interface Clip extends Box { owner?: Element; parent?: Clip }

export interface PageClone {
  html: HTMLElement;
  document: Document;
  width: number;
  height: number;
  background: string[];
  /** Images to load into the copy once the synchronous part is over. */
  images: { image: HTMLElement; source: string | HTMLCanvasElement }[];
}

/** Shadows and focus rings paint outside an element's box. */
const INK = 64;
const XHTML = "http://www.w3.org/1999/xhtml";
const EMPTY_TAGS = new Set(["script", "noscript", "template", "style", "link", "meta", "title", "base", "head"]);
const EXCLUDED = '[data-lh-snapshot], [role="tooltip"], [data-slot="tooltip-content"]';

const px = (value: string): number => Number.parseFloat(value) || 0;
const intersects = (a: Box, b: Box, margin = 0): boolean =>
  a.right > b.left - margin && a.left < b.right + margin && a.bottom > b.top - margin && a.top < b.bottom + margin;
const near = (a: number, b: number): boolean => Math.abs(a - b) < 0.1;
const isHtml = (element: Element): element is HTMLElement => element.namespaceURI === XHTML;
const outOfFlow = (style: CSSStyleDeclaration): boolean => style.position === "absolute" || style.position === "fixed";
const clipsPaint = (style: CSSStyleDeclaration): boolean => style.overflowX !== "visible" || style.overflowY !== "visible";
/** Clips every descendant, fixed ones included. */
const containsPaint = (style: CSSStyleDeclaration): boolean =>
  style.contentVisibility === "auto" || /paint|strict|content/.test(style.contain);

function set(element: Element, properties: Record<string, string>): void {
  const style = (element as HTMLElement).style;
  for (const name in properties) style.setProperty(name, properties[name]!, "important");
}

/** The copy is parsed as XML, which rejects names HTML allows. */
function cleanAttributes(element: Element): void {
  for (const attribute of [...element.attributes]) {
    const valid = attribute.namespaceURI ? true : /^[A-Za-z_][\w.-]*$/.test(attribute.name) && attribute.name !== "xmlns";
    if (!valid || /^on/i.test(attribute.name)) element.removeAttributeNode(attribute);
  }
}

/** A margin after collapsing: the largest positive part plus the smallest negative part. */
interface Margin { positive: number; negative: number }
const total = (margin: Margin): number => margin.positive + margin.negative;
const isBlock = (style: CSSStyleDeclaration): boolean => style.display === "block" || style.display === "list-item";

/** A block's margin includes those of the edge children that collapse through it. */
function collapsedMargin(element: Element, style: CSSStyleDeclaration, edge: "top" | "bottom", own = true): Margin {
  const value = own ? px(edge === "top" ? style.marginTop : style.marginBottom) : 0;
  const margin = { positive: Math.max(value, 0), negative: Math.min(value, 0) };
  const inset = edge === "top" ? px(style.paddingTop) + px(style.borderTopWidth) : px(style.paddingBottom) + px(style.borderBottomWidth);
  if (!isBlock(style) || inset || clipsPaint(style) || containsPaint(style) || outOfFlow(style) || style.float !== "none" || /layout/.test(style.contain)) return margin;
  const nodes = edge === "top" ? [...element.childNodes] : [...element.childNodes].toReversed();
  for (const node of nodes) {
    if (node.nodeType === Node.TEXT_NODE && node.textContent?.trim()) break;
    if (!(node instanceof Element)) continue;
    const childStyle = getComputedStyle(node);
    if (childStyle.display === "none" || outOfFlow(childStyle)) continue;
    if (/^(inline|contents)/.test(childStyle.display) || childStyle.float !== "none") break;
    // An explicit height can keep the child's edge away from this one.
    if (!near(node.getBoundingClientRect()[edge], element.getBoundingClientRect()[edge])) break;
    const inner = collapsedMargin(node, childStyle, edge);
    margin.positive = Math.max(margin.positive, inner.positive); margin.negative = Math.min(margin.negative, inner.negative);
    break;
  }
  return margin;
}

export function clonePage(page: Document, actionName: string): PageClone {
  const view = page.defaultView!;
  const width = view.innerWidth, height = view.innerHeight;
  const screen: Clip = { left: 0, top: 0, right: width, bottom: height };
  // Nodes in a document without a window never load, run or upgrade.
  const inert = page.implementation.createHTMLDocument("");
  const images: PageClone["images"] = [];
  const copies = new Map<Element, HTMLElement>();
  const scrolled = new Set<Element>();
  const animated = runningAnimations(page);

  const shallow = (source: Element): HTMLElement => {
    const copy = inert.importNode(source, false) as HTMLElement;
    cleanAttributes(copy);
    return copy;
  };

  /** Swap an element for another tag that looks the same to its surroundings. */
  const replace = (style: CSSStyleDeclaration, tag: string): HTMLElement => {
    const copy = inert.createElement(tag);
    // In Chromium, baseline-source resets a vertical-align written before it.
    for (const name of style) if (name !== "vertical-align") copy.style.setProperty(name, style.getPropertyValue(name));
    copy.style.setProperty("vertical-align", style.verticalAlign);
    if (style.display === "inline") copy.style.display = "inline-block";
    return copy;
  };

  const placeholder = (source: Element, style: CSSStyleDeclaration, label: string): HTMLElement => {
    const copy = replace(style, "div");
    set(copy, { display: style.display.startsWith("inline") ? "inline-flex" : "flex", "align-items": "center", "justify-content": "center",
      "box-sizing": "border-box", width: `${(source as HTMLElement).offsetWidth}px`, height: `${(source as HTMLElement).offsetHeight}px`,
      padding: "12px", overflow: "hidden", filter: "none", border: "1px solid var(--border, #888)", background: "var(--card, #eee)",
      color: "var(--muted-foreground, #666)", "-webkit-text-fill-color": "currentcolor", font: "14px var(--font-ui, sans-serif)", "text-align": "center" });
    copy.textContent = label;
    return copy;
  };

  const image = (style: CSSStyleDeclaration, content: string | HTMLCanvasElement): HTMLElement => {
    const copy = replace(style, "img");
    images.push({ image: copy, source: content });
    return copy;
  };

  /** Copy the pixels now; encoding them can wait. */
  const freeze = (source: HTMLCanvasElement | HTMLVideoElement, w: number, h: number): HTMLCanvasElement | undefined => {
    if (!w || !h) return undefined;
    const canvas = page.createElement("canvas"); canvas.width = w; canvas.height = h;
    const context = canvas.getContext("2d");
    if (!context) return undefined;
    try { context.drawImage(source, 0, 0, w, h); context.getImageData(0, 0, 1, 1); return canvas; }
    catch { return undefined; } // Pixels from another site cannot be read.
  };

  /** A clip does not apply to a positioned element anchored outside its owner. */
  const clipFor = (element: Element, style: CSSStyleDeclaration, clip: Clip): Clip => {
    if (style.position === "fixed") return screen;
    if (style.position !== "absolute") return clip;
    const anchor = (element as HTMLElement).offsetParent;
    let current = clip;
    while (current.owner && current.parent && !(anchor && current.owner.contains(anchor))) current = current.parent;
    return current;
  };

  const showsDescendant = (element: Element, clip: Clip): boolean => {
    for (const child of element.children) {
      const box = child.getBoundingClientRect();
      if (intersects(box, screen)) {
        const style = getComputedStyle(child);
        if (style.display !== "none" && intersects(box, clipFor(child, style, clip))) return true;
      }
      if (showsDescendant(child, clip)) return true;
    }
    return false;
  };

  /** Whether an element can become an empty box without moving its neighbors. */
  const canSkip = (element: Element, style: CSSStyleDeclaration, clip: Clip): boolean => {
    if (!/^(block|flex|grid|list-item|flow-root)$/.test(style.display) && !(element instanceof SVGElement)) return false;
    const box = element.getBoundingClientRect();
    if (!box.width || !box.height || intersects(box, clip, INK)) return false;
    return containsPaint(style) || !showsDescendant(element, clip);
  };

  const emptyBox = (source: Element, style: CSSStyleDeclaration): HTMLElement => {
    const copy = shallow(source);
    copy.removeAttribute("src");
    set(copy, { width: style.width, height: style.height, "min-width": "0", "min-height": "0", "max-width": "none", "max-height": "none",
      flex: "0 0 auto", overflow: "hidden", "content-visibility": "visible", visibility: "hidden",
      "margin-top": `${total(collapsedMargin(source, style, "top"))}px`, "margin-bottom": `${total(collapsedMargin(source, style, "bottom"))}px` });
    return copy;
  };

  /** An element's in-flow child boxes, looking through display: contents. */
  const flowChildren = (element: Element): { child: Element; style: CSSStyleDeclaration }[] => [...element.children].flatMap(child => {
    const style = getComputedStyle(child);
    if (style.display === "contents") return flowChildren(child);
    return style.display === "none" || outOfFlow(style) || !copies.has(child) ? [] : [{ child, style }];
  });

  /** An image cannot be scrolled, so move the content instead. Pulling up the
   * first child moves the rest with it and leaves sticky elements sticking. */
  const applyScroll = (source: Element, style: CSSStyleDeclaration, copy: HTMLElement, x: number, y: number): void => {
    const children = flowChildren(source);
    const first = children[0];
    const column = /flex$/.test(style.display) && style.flexDirection === "column";
    const block = /^(block|list-item|flow-root|inline-block)$/.test(style.display);
    const hasText = [...source.childNodes].some(node => node.nodeType === Node.TEXT_NODE && node.textContent?.trim());
    let shiftY = y;
    if (y && first && !hasText && (column || (block && !/^inline/.test(first.style.display)))) {
      shiftY = 0;
      if (column) {
        set(copy, { "justify-content": "flex-start" });
        for (const { child, style: childStyle } of children) set(copies.get(child)!, { flex: "0 0 auto", height: childStyle.height,
          "margin-top": childStyle.marginTop, "margin-bottom": childStyle.marginBottom });
        set(copies.get(first.child)!, { "margin-top": `${px(first.style.marginTop) - y}px` });
      } else {
        const target = total(collapsedMargin(first.child, first.style, "top")) - y;
        // An emptied box has no children left whose margins could collapse with its own.
        const inner = copies.get(first.child)!.hasChildNodes() ? collapsedMargin(first.child, first.style, "top", false) : { positive: 0, negative: 0 };
        const pulled = target - inner.positive;
        set(copies.get(first.child)!, { "margin-top": `${pulled <= inner.negative ? pulled : target - inner.negative}px` });
      }
    }
    if (!x && !shiftY) return;
    for (const { child, style: childStyle } of children) {
      if (childStyle.position === "sticky") continue;
      set(copies.get(child)!, { position: "relative", left: `${px(childStyle.left) - x}px`, top: `${px(childStyle.top) - shiftY}px`, right: "auto", bottom: "auto" });
    }
    for (const node of [...copy.childNodes]) if (node.nodeType === Node.TEXT_NODE && node.textContent?.trim()) {
      const span = inert.createElement("span");
      set(span, { position: "relative", left: `${-x}px`, top: `${-shiftY}px` });
      node.replaceWith(span); span.append(node);
    }
  };

  const special = (source: HTMLElement, style: CSSStyleDeclaration): HTMLElement | undefined => {
    switch (source.localName) {
      case "iframe": case "object": case "embed":
        return placeholder(source, style, source.title || source.getAttribute("aria-label") || "Embedded content");
      case "canvas": {
        const canvas = source as HTMLCanvasElement;
        if (!canvas.width || !canvas.height) return undefined;
        const pixels = freeze(canvas, canvas.width, canvas.height);
        return pixels ? image(style, pixels) : placeholder(source, style, source.title || "Drawing");
      }
      case "video": {
        const video = source as HTMLVideoElement;
        const pixels = freeze(video, video.videoWidth, video.videoHeight);
        return pixels ? image(style, pixels) : placeholder(source, style, source.title || "Video");
      }
      case "img": {
        const picture = source as HTMLImageElement;
        if (!picture.naturalWidth || !picture.currentSrc) return undefined;
        const copy = shallow(source);
        for (const name of ["src", "srcset", "sizes", "loading"]) copy.removeAttribute(name);
        set(copy, { width: style.width, height: style.height });
        images.push({ image: copy, source: picture.currentSrc });
        return copy;
      }
      case "input": {
        const input = source as HTMLInputElement, copy = shallow(source);
        if (input.type === "password") copy.setAttribute("value", "•".repeat(input.value.length));
        else if (input.type !== "file") copy.setAttribute("value", input.value);
        copy.toggleAttribute("checked", input.checked);
        return copy;
      }
      case "textarea": {
        const area = source as HTMLTextAreaElement;
        if (!area.scrollTop && !area.scrollLeft) { const copy = shallow(source); copy.textContent = area.value; return copy; }
        const copy = replace(style, "div"), text = inert.createElement("span");
        set(copy, { overflow: "hidden" });
        set(text, { position: "relative", top: `${-area.scrollTop}px`, left: `${-area.scrollLeft}px` });
        text.textContent = area.value; copy.append(text);
        return copy;
      }
      case "select": {
        const select = source as HTMLSelectElement, copy = inert.importNode(source, true) as HTMLSelectElement;
        for (const element of [copy, ...copy.querySelectorAll("*")]) cleanAttributes(element);
        for (const [index, option] of [...copy.options].entries()) option.toggleAttribute("selected", select.options[index]?.selected);
        return copy;
      }
    }
    return undefined;
  };

  const visit = (source: Element, parentClip: Clip): HTMLElement | null => {
    if (source.matches(EXCLUDED)) return null;
    if (EMPTY_TAGS.has(source.localName)) return inert.createElement(source.localName);
    const style = getComputedStyle(source);
    if (!isHtml(source)) {
      if (style.display !== "none" && canSkip(source, style, clipFor(source, style, parentClip))) return emptyBox(source, style);
      // SAFETY: only `style` and Element members are used on copies, and SVG and MathML elements have both.
      const copy = inert.importNode(source, true) as unknown as HTMLElement;
      for (const element of [copy, ...copy.querySelectorAll("*")]) cleanAttributes(element);
      return copy;
    }
    if (style.display === "none") return shallow(source);
    const clip = clipFor(source, style, parentClip);
    const skipped = style.display !== "contents" && canSkip(source, style, clip);
    const finished = skipped ? emptyBox(source, style) : special(source, style);
    const copy = finished ?? shallow(source);
    copies.set(source, copy);
    if (!finished) copyChildren(source, style, copy, clip);
    if (style.contentVisibility === "auto") set(copy, { "content-visibility": "visible", contain: "layout style paint" });
    // Content anchored to a scrolled box moves with it, but margins do not reach it.
    const anchor = style.position === "absolute" ? source.offsetParent : null;
    if (anchor && scrolled.has(anchor)) set(copy, { top: `${px(style.top) - anchor.scrollTop}px`, left: `${px(style.left) - anchor.scrollLeft}px`,
      right: "auto", bottom: "auto", width: style.width, height: style.height });
    for (const name of animated.get(source) ?? []) copy.style.setProperty(name, style.getPropertyValue(name), "important");
    // The action's own button, in case the host has already marked it busy.
    if (source.localName === "button" && source.getAttribute("aria-label") === actionName) { copy.removeAttribute("disabled"); copy.removeAttribute("aria-busy"); }
    return copy;
  };

  const copyChildren = (source: HTMLElement, style: CSSStyleDeclaration, copy: HTMLElement, clip: Clip): void => {
    let inner = clip;
    const clips = style.display !== "contents" && !/^inline$/.test(style.display) && clipsPaint(style);
    const x = clips ? source.scrollLeft : 0, y = clips ? source.scrollTop : 0;
    if (clips) {
      const box = source.getBoundingClientRect();
      inner = { left: Math.max(clip.left, box.left), top: Math.max(clip.top, box.top), right: Math.min(clip.right, box.right),
        bottom: Math.min(clip.bottom, box.bottom), owner: source, parent: clip };
      if (x || y) scrolled.add(source);
    }
    for (const node of source.childNodes) {
      if (node.nodeType === Node.TEXT_NODE) copy.append(inert.importNode(node));
      else if (node instanceof Element) { const child = visit(node, inner); if (child) copy.append(child); }
    }
    if (!clips) return;
    if (/auto|scroll/.test(style.overflowX + style.overflowY) || x || y) {
      // Scrollbars that take up space are not drawn in an image; keep their room.
      const left = source.clientLeft - px(style.borderLeftWidth);
      const right = source.offsetWidth - source.clientWidth - source.clientLeft - px(style.borderRightWidth);
      const bottom = source.offsetHeight - source.clientHeight - px(style.borderTopWidth) - px(style.borderBottomWidth);
      set(copy, { overflow: "hidden", "scrollbar-gutter": "auto" });
      if (left >= 1) set(copy, { "padding-left": `${px(style.paddingLeft) + left}px` });
      if (right >= 1) set(copy, { "padding-right": `${px(style.paddingRight) + right}px` });
      if (bottom >= 1) set(copy, { "padding-bottom": `${px(style.paddingBottom) + bottom}px` });
    }
    if (x || y) applyScroll(source, style, copy, x, y);
  };

  const root = page.documentElement, rootStyle = getComputedStyle(root);
  const html = shallow(root);
  copies.set(root, html);
  const body = visit(page.body, screen);
  if (!body) throw new Error("The page has no visible content.");
  html.append(body);
  if (view.scrollX || view.scrollY) applyScroll(root, rootStyle, html, view.scrollX, view.scrollY);
  set(html, { display: "flow-root", position: "relative", width: `${width}px`, height: `${height}px`, "box-sizing": "border-box", overflow: "hidden" });
  return { html, document: inert, width, height, images, background: [rootStyle.backgroundColor, getComputedStyle(page.body).backgroundColor] };
}

/** Animations restart in an image, so an element fading in would be blank. */
function runningAnimations(page: Document): Map<Element, Set<string>> {
  const animated = new Map<Element, Set<string>>();
  for (const animation of page.getAnimations()) {
    const effect = animation.effect;
    if (!(effect instanceof KeyframeEffect) || !effect.target || effect.pseudoElement) continue;
    const names = animated.get(effect.target) ?? new Set<string>();
    for (const keyframe of effect.getKeyframes()) for (const name of Object.keys(keyframe)) {
      if (!/^(offset|computedOffset|easing|composite)$/.test(name)) names.add(name.replace(/[A-Z]/g, letter => `-${letter.toLowerCase()}`));
    }
    animated.set(effect.target, names);
  }
  return animated;
}
