import type { Settings } from "./settings.ts";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const two = (value: number): string => String(value).padStart(2, "0");

/** learnharness-YYYY-MM-DD-HHmm.png, in local time. */
export const fileName = (date: Date): string =>
  `learnharness-${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}-${two(date.getHours())}${two(date.getMinutes())}.png`;

type DateStyle = Pick<Settings, "date" | "clock">;
/** "Dec 21, 2026 20:26 UTC-8", "Dec 21, 2026 8:26 PM UTC-8" or "Dec 21, 2026", in local time. */
export function timestamp(date: Date, style: DateStyle, offsetMinutes = -date.getTimezoneOffset()): string {
  const day = `${MONTHS[date.getMonth()]} ${two(date.getDate())}, ${date.getFullYear()}`;
  if (style.date !== "time") return day;
  const hours = date.getHours(), minutes = two(date.getMinutes());
  const time = style.clock === "24" ? `${two(hours)}:${minutes}` : `${hours % 12 || 12}:${minutes} ${hours < 12 ? "AM" : "PM"}`;
  const size = Math.abs(offsetMinutes), rest = size % 60;
  return `${day} ${time} UTC${offsetMinutes < 0 ? "-" : "+"}${Math.floor(size / 60)}${rest ? `:${two(rest)}` : ""}`;
}

/** Whole characters as readers see them, so an emoji or accented letter is never split. */
const characters = (text: string): string[] => [...new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(text)].map(part => part.segment);

/** Drops characters that cannot be drawn or that change the direction of the text after them. */
const cleanTitle = (title: string): string => title.replace(/[\p{Cc}\p{Cs}\u202a-\u202e\u2066-\u2069]/gu, " ").replace(/\s+/g, " ").trim();

/** The line above the window, or nothing when it would have nothing to say.
 * A title too long for it is cut short; the date never is. */
export function caption(title: string, date: Date, style: DateStyle & Pick<Settings, "title">, fits: (text: string) => boolean): string {
  const name = style.title ? cleanTitle(title) : "", dated = style.date !== "off";
  if (!name && !dated) return "";
  const ending = `created with LearnHarness${dated ? `, ${timestamp(date, style)}` : ""}`;
  // The invisible marks keep a right-to-left title from reordering the rest of the line.
  const line = (text: string): string => `\u2068${text}\u2069 · ${ending}`;
  if (name && fits(line(name))) return line(name);
  const letters = characters(name), shorten = (count: number): string => line(`${letters.slice(0, count).join("").trimEnd()}…`);
  let short = 0, long = letters.length;
  while (long - short > 1) { const middle = (short + long) >> 1; if (fits(shorten(middle))) short = middle; else long = middle; }
  return short ? shorten(short) : `C${ending.slice(1)}`;
}
