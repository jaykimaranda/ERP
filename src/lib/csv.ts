export type Cell = string | number | undefined;
export type Columns<T> = [header: string, cell: (row: T) => Cell][];

/** Typed text that starts like a formula gets a ' in front, so a spreadsheet can't run it. */
function toCell(value: Cell) {
  if (value === undefined) return "";
  if (typeof value === "number") return String(value);
  const safe = /^\s*[=+\-@]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

/** Starts with a mark that makes Excel read accents correctly. */
export const toCsv = <T>(columns: Columns<T>, rows: T[]) =>
  "\uFEFF" + [
    columns.map(([header]) => header),
    ...rows.map((row) => columns.map(([, cell]) => toCell(cell(row)))),
  ].map((cells) => `${cells.join(",")}\r\n`).join("");

/** "2:41 PM" becomes "14:41", which every spreadsheet can sort. */
export function to24Hours(time: string) {
  const [, hour, minute, half] = /^(\d+):(\d+)\s*([AP])M$/i.exec(time) ?? [];
  if (!half) return time;
  const hours = (Number(hour) % 12) + (half.toUpperCase() === "P" ? 12 : 0);
  return `${String(hours).padStart(2, "0")}:${minute}`;
}
