import { api, ApiError, messageOf } from "@/lib/api";

// Who is logged in. The backend checks every request again, so nothing here
// protects anything. It only decides which screen to show.
export type Role = "admin" | "staff";
export type Account = { id: string; username: string; name: string; role: Role; /** Can look, but not save. */ demo: boolean };
export const ROLES: Record<Role, string> = { admin: "Admin", staff: "Staff" };

export type Session =
  | { status: "checking" }
  | { status: "in"; account: Account }
  | { status: "out"; note?: string; /** Whether the login page offers the demo. */ demo?: boolean }
  /** There are no users yet. The first admin is made at `url`. */
  | { status: "setup"; url: string }
  | { status: "offline"; message: string };

type State = { account: Account | null; logout_after_minutes: number; setup_url: string | null; demo: boolean };

export const CHECKING: Session = { status: "checking" };
let session: Session = CHECKING;
let logoutAfter = 60 * 60_000;
const listeners = new Set<() => void>();

export const currentSession = () => session;
export const currentAccount = () => (session.status === "in" ? session.account : null);

function show(next: Session) {
  session = next;
  listeners.forEach((listener) => listener());
}

/** Asks the backend who is logged in. Also tells it that the app is still in use. */
export async function checkSession() {
  const before = session;
  try {
    if (isLeaving()) await finishLogout();
    const state = await api<State>("/api/state");
    // Someone logged in or out while we were asking, so this answer is old.
    if (session !== before) return;
    logoutAfter = state.logout_after_minutes * 60_000;
    if (state.account) {
      if (before.status !== "in" || JSON.stringify(before.account) !== JSON.stringify(state.account)) show({ status: "in", account: state.account });
    } else if (state.setup_url) show({ status: "setup", url: state.setup_url });
    else if (before.status !== "out" || before.demo !== state.demo) {
      show({ status: "out", demo: state.demo, note: before.status === "in" ? "You were logged out. Log in again." : before.status === "out" ? before.note : undefined });
    }
  } catch (error) {
    // A short break in the connection shouldn't throw away what someone is typing.
    if (session === before && before.status !== "in") show({ status: "offline", message: messageOf(error) });
  }
}

export async function logIn(username: string, password: string) {
  // Otherwise its late answer could remove the new login.
  if (isLeaving()) await finishLogout();
  enter(await api<Account>("/api/login", "POST", { username, password }));
}

/** The backend opens the demo itself, so there is no password for it here or anywhere else. */
export async function startDemo() {
  if (isLeaving()) await finishLogout();
  enter(await api<Account>("/api/demo", "POST"));
}

function enter(account: Account) {
  markUse(true);
  show({ status: "in", account });
}

/** What to call someone's role on the screen. */
export const roleOf = ({ role, demo }: Pick<Account, "role" | "demo">) => (demo ? "Demo" : ROLES[role]);

export async function logOut(note?: string) {
  // The screen closes first, also when the backend can't be reached.
  try { localStorage.setItem(LEAVING, "1"); } catch { /* Then only a slow or lost request is not repeated. */ }
  show({ status: "out", note });
  await finishLogout().catch(() => {});
  // Finds out whether to offer the demo.
  void checkSession();
}

// Stays until the backend has answered. A refresh in the meantime, or a lost
// connection, would otherwise bring the person back in.
const LEAVING = "erp-logging-out";
let leaving: Promise<void> | null = null;

const isLeaving = () => {
  try { return leaving !== null || localStorage.getItem(LEAVING) !== null; } catch { return leaving !== null; }
};

function finishLogout() {
  leaving ??= api("/api/logout", "POST")
    .then(() => { try { localStorage.removeItem(LEAVING); } catch { /* It was never saved. */ } })
    .finally(() => { leaving = null; });
  return leaving;
}

/** For pages that ask the backend for something: shows the login again when it has run out. */
export function noticeLogout(error: unknown) {
  if (!(error instanceof ApiError)) return;
  if (error.status === 401) {
    show({ status: "out", note: "You were logged out. Log in again." });
    void checkSession();
  }
  // The role may have just changed.
  if (error.status === 403) void checkSession();
}

// ---------- Logging out after a time without use ----------

const USED = "erp-last-used";
let lastUsed = 0;
let lastAsked = 0;

/** Shared between tabs, so a forgotten tab doesn't log out the one in use. */
function markUse(force = false) {
  const now = Date.now();
  if (!force && now - lastUsed < 5_000) return;
  lastUsed = now;
  try { localStorage.setItem(USED, String(now)); } catch { /* Then each tab keeps its own time. */ }
}

function lastUse() {
  try { return Math.max(lastUsed, Number(localStorage.getItem(USED)) || 0); } catch { return lastUsed; }
}

function onUse() {
  if (session.status !== "in" || tooLong()) return;
  markUse();
  if (Date.now() - lastAsked > logoutAfter / 6) ask();
}

function ask() {
  lastAsked = Date.now();
  void checkSession();
}

/** True when it also logged the person out. */
function tooLong() {
  if (session.status !== "in" || Date.now() - lastUse() < logoutAfter) return false;
  void logOut("You were logged out because the app wasn't used for a while.");
  return true;
}

/** Coming back to the tab: someone may have been logged out or switched off in the meantime. */
function onReturn() {
  if (document.visibilityState !== "visible" || tooLong()) return;
  ask();
}

let stop = () => {};
function start() {
  markUse(true);
  ask();
  const timer = setInterval(tooLong, 15_000);
  const uses = ["pointerdown", "keydown", "scroll"] as const;
  uses.forEach((event) => window.addEventListener(event, onUse, { capture: true, passive: true }));
  document.addEventListener("visibilitychange", onReturn);
  stop = () => {
    clearInterval(timer);
    uses.forEach((event) => window.removeEventListener(event, onUse, { capture: true }));
    document.removeEventListener("visibilitychange", onReturn);
  };
}

export function onSessionChange(listener: () => void) {
  if (listeners.size === 0) start();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) stop();
  };
}
