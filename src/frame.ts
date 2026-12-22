import { caption } from "./labels.ts";
import type { Settings } from "./settings.ts";

/** What the frame says about the picture inside it, and which parts it has. */
export interface Details { title: string; taken: Date; settings: Settings }

/** Space around the window, in CSS pixels. */
const SIDE = 12, HEADER = 34, FOOTER = 44;
/** The corner of the window in LearnHarness's README. */
const CORNER = 16;
const WINDOW_CORNER = 8;
/** The README window's shadow, measured from its picture, and the clear space it fades out in. */
const SHADOW = { blur: 25, down: 9, color: "rgb(0 0 0 / 0.44)", side: 34, above: 26, below: 41 };

function withShadow(card: HTMLCanvasElement, at: (value: number) => number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = card.width + 2 * at(SHADOW.side); canvas.height = card.height + at(SHADOW.above) + at(SHADOW.below);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("The browser could not create the image.");
  context.shadowColor = SHADOW.color; context.shadowBlur = at(SHADOW.blur); context.shadowOffsetY = at(SHADOW.down);
  context.drawImage(card, at(SHADOW.side), at(SHADOW.above));
  return canvas;
}

/** LearnHarness's mark: a gray ring joining an open circle and a solid one. */
function drawMark(context: CanvasRenderingContext2D, left: number, top: number, size: number, ink: string, background: readonly string[]): void {
  const circle = (x: number, y: number, radius: number) => { context.beginPath(); context.arc(left + x * size, top + y * size, radius * size, 0, Math.PI * 2); };
  context.lineWidth = 0.06 * size;
  context.strokeStyle = "rgb(148,148,148)"; circle(0.5, 0.5, 0.383); context.stroke();
  for (const color of background) { context.fillStyle = color; circle(0.766, 0.234, 0.234); context.fill(); }
  context.strokeStyle = ink; circle(0.766, 0.234, 0.204); context.stroke();
  context.fillStyle = ink; circle(0.234, 0.766, 0.234); context.fill();
}

/** Sets the window in a card with rounded corners, a dated line above it, the logo below and a soft shadow.
 * A part that is turned off leaves no gap; without the line and the logo there is no card, only the window. */
export async function frameWindow(image: HTMLImageElement, width: number, height: number, ratio: number, background: readonly string[], details: Details): Promise<HTMLCanvasElement> {
  const theme = getComputedStyle(document.documentElement);
  const read = (name: string, fallback: string): string => theme.getPropertyValue(name).trim() || fallback;
  const ink = read("--foreground", "#808080"), border = read("--border", "#808080");
  // Whole output pixels keep the window as sharp as it is on screen.
  const at = (value: number): number => Math.round(value * ratio);
  const lineFont = `${at(13)}px ${read("--font-prose", "sans-serif")}`, nameFont = `700 ${at(18)}px ${read("--font-title", "serif")}`;
  // A canvas does not wait for fonts. Each alphabet has its own font file, so name the text that needs one.
  await Promise.allSettled([document.fonts.load(lineFont, `${details.title}… created with LearnHarness`), document.fonts.load(nameFont, "LearnHarness")]);

  const canvas = document.createElement("canvas"), context = canvas.getContext("2d");
  if (!context) throw new Error("The browser could not create the image.");
  const { settings } = details, innerWidth = at(width), innerHeight = at(height), textLeft = at(SIDE + 2);
  context.font = lineFont;
  const words = caption(details.title, details.taken, settings, text => context.measureText(text).width <= innerWidth + 2 * at(SIDE) - 2 * textLeft);
  const card = words !== "" || settings.logo;
  const left = card ? at(SIDE) : 0, top = words ? at(HEADER) : left, footer = top + innerHeight;
  const corner = at(card ? WINDOW_CORNER : CORNER);
  // Resizing a canvas also resets its font.
  canvas.width = innerWidth + 2 * left; canvas.height = footer + (settings.logo ? at(FOOTER) : left);
  const line = Math.max(1, at(1));
  const outline = (x: number, y: number, w: number, h: number, radius: number) => {
    context.beginPath(); context.roundRect(x + line / 2, y + line / 2, w - line, h - line, radius - line / 2);
    context.lineWidth = line; context.strokeStyle = border; context.stroke();
  };

  context.beginPath(); context.roundRect(0, 0, canvas.width, canvas.height, at(CORNER)); context.clip();
  for (const color of background) { context.fillStyle = color; context.fillRect(0, 0, canvas.width, canvas.height); }

  context.save();
  context.beginPath(); context.roundRect(left, top, innerWidth, innerHeight, corner); context.clip();
  context.drawImage(image, left, top, innerWidth, innerHeight);
  context.restore();
  outline(left, top, innerWidth, innerHeight, corner);

  context.textBaseline = "middle"; context.fillStyle = ink;
  if (words) { context.font = lineFont; context.fillText(words, textLeft, at(HEADER / 2 + 1)); }
  if (settings.logo) {
    context.font = nameFont;
    context.fillText("LearnHarness", at(SIDE + 2 + 20 + 8), footer + at(FOOTER / 2 + 1));
    drawMark(context, textLeft, footer + at((FOOTER - 20) / 2), at(20), ink, background);
  }
  if (card) outline(0, 0, canvas.width, canvas.height, at(CORNER));
  return settings.shadow ? withShadow(canvas, at) : canvas;
}
