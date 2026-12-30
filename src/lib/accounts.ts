// SAMPLE LOGIN ONLY. It runs in the browser, so it keeps nobody out and
// protects nothing. When a real login is chosen, replace logIn, logOut and
// the saved account here. The screens can stay as they are.
export type Account = { username: string; name: string; role: "Admin" | "Staff" };

/** Made-up accounts, shown on the login page. Never put a real password here. */
export const SAMPLE_LOGINS: { account: Account; password: string }[] = [
  { account: { username: "admin", name: "Ana Reyes", role: "Admin" }, password: "try-admin" },
  { account: { username: "staff", name: "Marco Silva", role: "Staff" }, password: "try-staff" },
];

/** Only the username is remembered, never the password. */
const KEY = "erp-account";

/** Used when the browser doesn't allow saving. It then lasts until a refresh. */
let unsaved: string | null = null;
const listeners = new Set<() => void>();

function savedUsername() {
  try {
    return localStorage.getItem(KEY) ?? unsaved;
  } catch {
    return unsaved;
  }
}

function save(username: string | null) {
  unsaved = username;
  try {
    if (username) localStorage.setItem(KEY, username);
    else localStorage.removeItem(KEY);
  } catch {
    // Kept in memory instead.
  }
  listeners.forEach((listener) => listener());
}

/** Who is logged in, or null. */
export const currentAccount = () => SAMPLE_LOGINS.find((l) => l.account.username === savedUsername())?.account ?? null;

/** Runs when someone logs in or out, also in another tab. */
export function onAccountChange(listener: () => void) {
  const other = (event: StorageEvent) => {
    if (event.key !== KEY && event.key !== null) return;
    unsaved = null;
    listener();
  };
  listeners.add(listener);
  window.addEventListener("storage", other);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", other);
  };
}

/** Returns whether it worked. Waits like a real login would, so the page won't need to change. */
export async function logIn(username: string, password: string): Promise<boolean> {
  const name = username.trim().toLowerCase();
  const match = SAMPLE_LOGINS.find((l) => l.account.username === name && l.password === password);
  if (match) save(match.account.username);
  return !!match;
}

export const logOut = () => save(null);
