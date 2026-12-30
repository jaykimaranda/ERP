// The products download: every product change in one day, week, month or quarter.
import { to24Hours, toCsv, type Columns } from "@/lib/csv";
import { addDays, formatDay, formatDays, formatFullDay, formatLongMonth } from "@/lib/format";
import type { Activity, ErpData, ProductChange } from "@/lib/types";

export const PERIODS = ["Daily", "Weekly", "Monthly", "Quarterly"] as const;
export type PeriodKind = (typeof PERIODS)[number];

export type Period = {
  /** The first and last day, both included. */
  start: string;
  end: string;
  /** Such as "Dec 28 to Jan 3, 2027". */
  label: string;
  /** Such as "This week". Empty for older periods. */
  nickname: string;
};

const NICKNAMES: Record<PeriodKind, [current: string, previous: string]> = {
  Daily: ["Today", "Yesterday"],
  Weekly: ["This week", "Last week"],
  Monthly: ["This month", "Last month"],
  Quarterly: ["This quarter", "Last quarter"],
};

/** The first day of the month that is `months` away from the month of `day`. */
function monthStart(day: string, months: number) {
  const [year, month] = day.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1 + months, 1)).toISOString().slice(0, 10);
}

/** The period that holds `today`, or an earlier one when `back` is above 0. Weeks start on Monday. */
export function getPeriod(kind: PeriodKind, today: string, back: number): Period {
  const nickname = NICKNAMES[kind][back] ?? "";
  if (kind === "Daily") {
    const day = addDays(today, -back);
    return { start: day, end: day, label: formatFullDay(day), nickname };
  }
  if (kind === "Weekly") {
    const sinceMonday = (new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7;
    const start = addDays(today, -sinceMonday - back * 7);
    const end = addDays(start, 6);
    return { start, end, label: `${formatDay(start)} to ${formatFullDay(end)}`, nickname };
  }
  if (kind === "Monthly") {
    const start = monthStart(today, -back);
    const month = start.slice(0, 7);
    return { start, end: addDays(monthStart(start, 1), -1), label: `${formatLongMonth(month)} ${start.slice(0, 4)}`, nickname };
  }
  const monthInQuarter = (Number(today.slice(5, 7)) - 1) % 3;
  const start = monthStart(today, -monthInQuarter - back * 3);
  const quarter = `Q${(Number(start.slice(5, 7)) + 2) / 3}`;
  const year = start.slice(0, 4);
  const last = monthStart(start, 2).slice(0, 7);
  return {
    start, end: addDays(monthStart(start, 3), -1), nickname,
    label: `${quarter} ${year}, ${formatLongMonth(start.slice(0, 7))} to ${formatLongMonth(last)}`,
  };
}

/** Any first and last day the person picks. */
export const customPeriod = (start: string, end: string): Period => ({ start, end, nickname: "", label: formatDays(start, end) });

export type ReportRow = { entry: Activity; change: ProductChange };

/** Newest first, like the activity log. */
export const changesIn = (data: ErpData, { start, end }: Period): ReportRow[] =>
  data.activity
    .filter((entry) => entry.date >= start && entry.date <= end)
    .flatMap((entry) => (entry.products ?? []).map((change) => ({ entry, change })));

/** The day of the oldest product change. */
export const firstDay = (data: ErpData) =>
  data.activity.reduce((first, entry) => (entry.products?.length && entry.date < first ? entry.date : first), data.today);

const COLUMNS: Columns<ReportRow> = [
  ["Date", ({ entry }) => entry.date],
  ["Time", ({ entry }) => to24Hours(entry.time)],
  ["SKU", ({ change }) => change.sku],
  ["Product", ({ change }) => change.name],
  ["Category", ({ change }) => change.category],
  ["What changed", ({ change }) => change.what],
  ["Quantity", ({ change }) => change.quantity],
  ["Unit", ({ change }) => change.unit],
  ["Old selling price", ({ change }) => change.oldPrice],
  ["New selling price", ({ change }) => change.newPrice],
  ["Old cost price", ({ change }) => change.oldCost],
  ["New cost price", ({ change }) => change.newCost],
  ["Reason or details", ({ change }) => change.note],
  ["Changed by", ({ entry }) => entry.person],
];

export const toReport = (rows: ReportRow[]) => toCsv(COLUMNS, rows);

/** Such as ERP-001-2026-12-30.csv. The number never restarts, and the date is the day of the export. */
export const numberedName = (number: number, day: string) => `ERP-${String(number).padStart(3, "0")}-${day}.csv`;
