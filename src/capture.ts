import { clonePage, type PageClone } from "./clone.ts";
import { dataUrl, inlineUrls, pageCss } from "./css.ts";
import { frameWindow, type Details } from "./frame.ts";

const SVG = "http://www.w3.org/2000/svg";
/** Restarted animations and a text cursor would not match the screen. */
const STILL = "*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}";
/** Characters XML forbids, such as the escape codes in terminal output. */
const NOT_XML = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g;
export const xmlText = (value: string): string => value.replace(NOT_XML, "");

const canvasBlob = (canvas: HTMLCanvasElement): Promise<Blob> => new Promise((resolve, reject) =>
  canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("The browser could not create the image.")), "image/png"));

async function loadImages(clone: PageClone, signal: AbortSignal): Promise<void> {
  await Promise.all(clone.images.map(async ({ image, source }) => {
    try { image.setAttribute("src", typeof source === "string" ? await dataUrl(source, signal) : source.toDataURL("image/png")); }
    catch { signal.throwIfAborted(); image.style.setProperty("background", "var(--card, #eee)", "important"); }
  }));
  await Promise.all([...clone.html.querySelectorAll<HTMLElement>('[style*="url("]')].map(async element => {
    element.setAttribute("style", await inlineUrls(element.getAttribute("style")!, document.baseURI, signal));
  }));
}

/** The page's :root rules now apply to the svg element, so it repeats the root's attributes. */
function buildSvg(clone: PageClone, css: readonly string[]): string {
  const { html, width, height } = clone;
  const svg = clone.document.createElementNS(SVG, "svg");
  for (const { name, value } of html.attributes) svg.setAttribute(name, value);
  const size: Record<string, string> = { display: "block", position: "static", width: `${width}px`, height: `${height}px`, "min-width": "0", "min-height": "0",
    "max-width": "none", "max-height": "none", margin: "0", padding: "0", "font-size": getComputedStyle(document.documentElement).fontSize };
  for (const name in size) svg.style.setProperty(name, size[name]!, "important");
  svg.setAttribute("width", String(width)); svg.setAttribute("height", String(height));
  const styles = [...css, STILL].map(text => { const style = clone.document.createElementNS(SVG, "style"); style.textContent = text; return style; });
  const content = clone.document.createElementNS(SVG, "foreignObject");
  content.setAttribute("width", String(width)); content.setAttribute("height", String(height));
  content.append(html); svg.append(...styles, content);
  return xmlText(new XMLSerializer().serializeToString(svg));
}

/** Copies the visible page before the first await, then turns the copy into a framed PNG. */
export async function capture(actionName: string, details: Details, signal: AbortSignal): Promise<Blob> {
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  const clone = clonePage(document, actionName);
  const [css] = await Promise.all([pageCss(document, signal), loadImages(clone, signal)]);
  // A data URL keeps the canvas readable; a blob URL would not.
  const image = new Image();
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(buildSvg(clone, css))}`;
  await image.decode();
  // The first draw makes the image lay out its text and pictures; the second has them ready.
  await frameWindow(image, clone.width, clone.height, ratio, clone.background, details);
  await new Promise(resolve => setTimeout(resolve, 30));
  signal.throwIfAborted();
  return canvasBlob(await frameWindow(image, clone.width, clone.height, ratio, clone.background, details));
}
