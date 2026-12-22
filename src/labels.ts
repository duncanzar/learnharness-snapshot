const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const two = (value: number): string => String(value).padStart(2, "0");

/** learnharness-YYYY-MM-DD-HHmm.png, in local time. */
export const fileName = (date: Date): string =>
  `learnharness-${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}-${two(date.getHours())}${two(date.getMinutes())}.png`;

/** "Dec 21, 2026 20:26 UTC-8", in local time. */
export function timestamp(date: Date, offsetMinutes = -date.getTimezoneOffset()): string {
  const size = Math.abs(offsetMinutes), minutes = size % 60;
  const zone = `UTC${offsetMinutes < 0 ? "-" : "+"}${Math.floor(size / 60)}${minutes ? `:${two(minutes)}` : ""}`;
  return `${MONTHS[date.getMonth()]} ${two(date.getDate())}, ${date.getFullYear()} ${two(date.getHours())}:${two(date.getMinutes())} ${zone}`;
}

/** Whole characters as readers see them, so an emoji or accented letter is never split. */
const characters = (text: string): string[] => [...new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(text)].map(part => part.segment);

/** Drops characters that cannot be drawn or that change the direction of the text after them. */
const cleanTitle = (title: string): string => title.replace(/[\p{Cc}\p{Cs}\u202a-\u202e\u2066-\u2069]/gu, " ").replace(/\s+/g, " ").trim();

/** The line above the window. A title too long for it is cut short; the date never is. */
export function caption(title: string, date: Date, fits: (text: string) => boolean): string {
  const ending = `created with LearnHarness, ${timestamp(date)}`, name = cleanTitle(title);
  // The invisible marks keep a right-to-left title from reordering the rest of the line.
  const line = (text: string): string => `\u2068${text}\u2069 · ${ending}`;
  if (name && fits(line(name))) return line(name);
  const letters = characters(name), shorten = (count: number): string => line(`${letters.slice(0, count).join("").trimEnd()}…`);
  let short = 0, long = letters.length;
  while (long - short > 1) { const middle = (short + long) >> 1; if (fits(shorten(middle))) short = middle; else long = middle; }
  return short ? shorten(short) : `C${ending.slice(1)}`;
}
