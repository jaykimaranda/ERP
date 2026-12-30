// Counts the product exports in this browser, so the number survives a refresh.
// A database will replace this, so that everyone shares one count.
const KEY = "erp-last-export-number";

/** Used when the browser doesn't allow saving, such as in some private windows. */
let unsaved = 0;

export function lastExportNumber() {
  try {
    const saved = Number(localStorage.getItem(KEY));
    return Math.max(unsaved, Number.isSafeInteger(saved) && saved > 0 ? saved : 0);
  } catch {
    return unsaved;
  }
}

export function saveExportNumber(number: number) {
  unsaved = number;
  try {
    localStorage.setItem(KEY, String(number));
  } catch {
    // The count then lasts until the page is refreshed.
  }
}

/** Such as ERP-001-2026-12-30.csv. The number never restarts, and the date is the day of the export. */
export const numberedName = (number: number, day: string) => `ERP-${String(number).padStart(3, "0")}-${day}.csv`;
