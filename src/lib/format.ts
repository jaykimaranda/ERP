const CURRENCY = "USD";

/** Always two decimals, such as $8.00 and $2.80. */
const money = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: CURRENCY,
});

// Dates are plain calendar days, so they are read and shown in UTC to stop
// them shifting by a day in other time zones.
const toDate = (day: string) => new Date(`${day}T00:00:00Z`);
const dateFormat = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-US", { timeZone: "UTC", ...options });

const shortDay = dateFormat({ month: "short", day: "numeric" });
const longDay = dateFormat({ weekday: "short", month: "short", day: "numeric", year: "numeric" });
const fullDay = dateFormat({ month: "short", day: "numeric", year: "numeric" });
const shortMonth = dateFormat({ month: "short" });
const longMonth = dateFormat({ month: "long" });

export const formatMoney = (amount: number) => money.format(amount);
/** Quantities, such as 34,268. */
export const formatCount = (count: number) => count.toLocaleString("en-US");
export const formatDay = (day: string) => shortDay.format(toDate(day));
export const formatFullDay = (day: string) => fullDay.format(toDate(day));
export const formatLongDay = (day: string) => longDay.format(toDate(day));
/** Months are written as "2026-12". */
export const formatMonth = (month: string) => shortMonth.format(toDate(`${month}-01`));
export const formatLongMonth = (month: string) => longMonth.format(toDate(`${month}-01`));

export const plural = (count: number, one: string, many = `${one}s`) =>
  `${count} ${count === 1 ? one : many}`;

/** Days from `today` until `day`. Negative means the day has passed. */
export const daysUntil = (day: string, today: string) =>
  Math.round((toDate(day).getTime() - toDate(today).getTime()) / 86_400_000);

export const addDays = (day: string, days: number) =>
  new Date(toDate(day).getTime() + days * 86_400_000).toISOString().slice(0, 10);

/** The month a number of months earlier, such as 2 before "2027-01" is "2026-11". */
export function monthsBefore(month: string, count: number) {
  const date = toDate(`${month}-01`);
  date.setUTCMonth(date.getUTCMonth() - count);
  return date.toISOString().slice(0, 7);
}

/** The first and last day to show, both included. */
export type Days = { start: string; end: string };

export const inDays = (day: string, days: Days | null) => !days || (day >= days.start && day <= days.end);

/** One day, or the first and last day of a range. */
export const formatDays = (start: string, end: string) =>
  start === end ? formatFullDay(start) : `${formatFullDay(start)} to ${formatFullDay(end)}`;

// The calendar works with Date objects in the person's own time zone.
export const dayToDate = (day: string) => new Date(`${day}T00:00:00`);
export const dateToDay = (date: Date) =>
  [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");

/** Uses the spelling already in the list, so " bags" does not become a second "Bags". */
export function sameChoice(text: string, options: string[]) {
  const clean = text.trim().replace(/\s+/g, " ");
  return options.find((o) => o.toLowerCase() === clean.toLowerCase()) ?? clean;
}
