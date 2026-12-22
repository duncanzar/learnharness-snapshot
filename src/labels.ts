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

/** The line above the window. A title too long for it is cut short; the date never is. */
export function caption(title: string, date: Date, fits: (text: string) => boolean): string {
  const ending = `created with LearnHarness, ${timestamp(date)}`;
  const letters = [...title.trim().replace(/\s+/g, " ")];
  if (!letters.length) return `C${ending.slice(1)}`;
  const whole = `${letters.join("")} · ${ending}`;
  if (fits(whole)) return whole;
  while (letters.length > 1) {
    letters.pop();
    const shorter = `${letters.join("").trimEnd()}… · ${ending}`;
    if (fits(shorter)) return shorter;
  }
  return `C${ending.slice(1)}`;
}
