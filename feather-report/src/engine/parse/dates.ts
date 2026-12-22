const DIGIT_ZEROS = [0x0660, 0x06f0, 0x0966, 0x09e6, 0x0e50, 0xff10];

/** Arabic, Persian, Hindi, Bengali, Thai and full-width digits to 0-9. */
export function asciiDigits(s: string): string {
  return s.replace(/[\u0660-\u0669\u06f0-\u06f9\u0966-\u096f\u09e6-\u09ef\u0e50-\u0e59\uff10-\uff19]/g, (c) => {
    const code = c.charCodeAt(0);
    const zero = DIGIT_ZEROS.find((z) => code >= z && code < z + 10)!;
    return String(code - zero);
  });
}

export const HALF_DAY_BEFORE = "오전|오후|上午|下午|午前|午後|凌晨|清晨|早上|中午|晚上";
export const HALF_DAY_AFTER = "[ap]\\.?\\s?m\\.?|ص|م|π\\.?μ\\.?|μ\\.?μ\\.?|SA|CH|ÖÖ|ÖS";

export function hour24(hour: number, marker: string | undefined): number {
  if (!marker) return hour;
  const pm = /^(p|오후|下午|午後|中午|晚上|م|μ\.?\s?μ|CH|ÖS)/i.test(marker);
  return (hour % 12) + (pm ? 12 : 0);
}

export type DateOrder = "dmy" | "mdy" | "ymd";

/** The three numbers of a written date, in the order they appear. */
export type DateParts = readonly [number, number, number];

export function toDay(parts: DateParts, order: DateOrder): number {
  let [y, m, d] = parts;
  if (order === "dmy") [d, m, y] = parts;
  if (order === "mdy") [m, d, y] = parts;
  if (y < 100) y += 2000;
  if (y > 2400) y -= 543; // Thai Buddhist calendar
  if (m < 1 || m > 12 || d < 1 || d > 31) return NaN;
  return Date.UTC(y, m - 1, d);
}

/**
 * 03/04/26 is March in Ohio and April in Leeds, and exports don't say which.
 * A number over 12 settles it. Failing that, messages are in time order,
 * so the right reading is the one that jumps backwards least.
 */
export function guessDateOrder(dates: DateParts[], twelveHourClock: boolean): DateOrder {
  if (dates.some(([a]) => a > 31)) return "ymd";
  if (dates.some(([a]) => a > 12)) return "dmy";
  if (dates.some(([, b]) => b > 12)) return "mdy";

  const cost = (order: DateOrder) => {
    let backwards = 0;
    let travelled = 0;
    let last = NaN;
    for (const parts of dates) {
      const day = toDay(parts, order);
      if (!Number.isNaN(last)) {
        if (day < last) backwards++;
        travelled += Math.abs(day - last);
      }
      last = day;
    }
    return backwards * 1e15 + travelled;
  };
  const dmy = cost("dmy");
  const mdy = cost("mdy");
  if (dmy !== mdy) return dmy < mdy ? "dmy" : "mdy";
  return twelveHourClock ? "mdy" : "dmy";
}

/** A real instant, as the uploader's own clock would have shown it. */
export function wallClock(instant: number | Date): number {
  const d = new Date(instant);
  return Date.UTC(
    d.getFullYear(),
    d.getMonth(),
    d.getDate(),
    d.getHours(),
    d.getMinutes(),
    d.getSeconds(),
  );
}
