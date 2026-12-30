"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { EmptyState } from "@/components/erp/loading";
import { checkSession, currentAccount, noticeLogout } from "@/lib/accounts";
import { api, ApiError, messageOf } from "@/lib/api";
import type { Change } from "@/lib/changes";
import type { ErpData } from "@/lib/types";
import { useDetail } from "@/lib/use-detail";

type Arrived = { logEntry: string | null; alert: boolean };

type Erp = {
  data: ErpData;
  /** Saves a change and shows the result. Returns a message for the person if it wasn't saved. */
  change: (change: Change) => Promise<string | null>;
  /** The newest data, also inside a function that started before it arrived. */
  latest: () => ErpData;
  /** What has just arrived and has not been shown yet, so it animates once. */
  arrived: Arrived;
  shown: (what: keyof Arrived) => void;
  /** Which product is open on the products page. */
  productDetail: ReturnType<typeof useDetail>;
  /** Which invoice or bill is open, so that an order can link straight to it. */
  invoiceDetail: ReturnType<typeof useDetail>;
};

const ErpContext = createContext<Erp | null>(null);
/** True while a change is being saved, so that buttons can't be pressed twice. */
const SavingContext = createContext(false);
export const useSaving = () => useContext(SavingContext);

/** Asks again this often, in case a live signal got lost. It also notices a new day. */
const EVERY = 5 * 60_000;
const RETRY = 5_000;

/** crypto.randomUUID() is missing when a phone opens the app over plain http. */
function newKey() {
  const hex = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");
}

/**
 * Holds the records from the database, shared by every page. The backend sends
 * a signal when anything changes, and then this asks for them again.
 */
export function ErpProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<ErpData | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [arrived, setArrived] = useState<Arrived>({ logEntry: null, alert: false });
  const productDetail = useDetail();
  const invoiceDetail = useDetail();
  const newest = useRef<ErpData | null>(null);
  const busy = useRef(false);
  // Requests are counted, so that a slow old answer never replaces a newer one.
  const asked = useRef(0);
  const showing = useRef(0);

  const shown = (what: keyof Arrived) => setArrived((a) => ({ ...a, [what]: what === "alert" ? false : null }));

  function show(next: ErpData, request: number) {
    if (request < showing.current) return;
    showing.current = request;
    const before = newest.current;
    newest.current = next;
    setData(next);
    setProblem(null);
    const me = currentAccount();
    if (me && (me.name !== next.account.name || me.role !== next.account.role)) void checkSession();
    if (!before) return;
    const entry = next.activity[0]?.id;
    const isNewAlert = next.alerts.some((a) => !a.read && !before.alerts.some((old) => old.sku === a.sku && old.level === a.level));
    setArrived((a) => ({
      logEntry: entry && entry !== before.activity[0]?.id ? entry : a.logEntry,
      alert: isNewAlert || a.alert,
    }));
  }

  // A change whose answer got lost. If the person sends the same one again, it
  // carries the same key, and the backend doesn't save it twice.
  const unsure = useRef<{ what: string; key: string } | null>(null);

  async function change({ path, method, body }: Change) {
    if (busy.current) return "The last change is still being saved. Try again in a moment.";
    busy.current = true;
    setSaving(true);
    const request = ++asked.current;
    const what = JSON.stringify([path, method, body]);
    const key = unsure.current?.what === what ? unsure.current.key : newKey();
    unsure.current = { what, key };
    try {
      show(await api<ErpData>(path, method, body, { "X-Change-Key": key }), request);
      unsure.current = null;
      return null;
    } catch (error) {
      noticeLogout(error);
      if (error instanceof ApiError && error.status === 0) {
        return "The connection was lost, so we don't know if this was saved. Try again: it won't be saved twice.";
      }
      unsure.current = null;
      return messageOf(error);
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }

  const ask = useRef(async () => {});
  useEffect(() => {
    let reading = false;
    let again = false;
    ask.current = async () => {
      if (reading) { again = true; return; }
      reading = true;
      do {
        again = false;
        const request = ++asked.current;
        try {
          show(await api<ErpData>("/api/erp"), request);
        } catch (error) {
          noticeLogout(error);
          setProblem(messageOf(error));
        }
      } while (again);
      reading = false;
    };

    // Browsers allow only a few open lines to one address, so hidden tabs let go of theirs.
    let line: EventSource | null = null;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const refresh = () => void ask.current();
    function connect() {
      clearTimeout(retry);
      if (line || document.visibilityState !== "visible") return;
      line = new EventSource("/api/live");
      // Something may have changed while there was no line.
      line.onopen = refresh;
      line.onmessage = refresh;
      line.onerror = () => {
        if (line?.readyState !== EventSource.CLOSED) return;
        line = null;
        refresh();
        retry = setTimeout(connect, RETRY);
      };
    }
    function hangUp() {
      clearTimeout(retry);
      line?.close();
      line = null;
    }
    function onVisible() {
      if (document.visibilityState === "visible") { refresh(); connect(); }
      else hangUp();
    }

    refresh();
    connect();
    const timer = setInterval(() => { if (document.visibilityState === "visible") refresh(); }, EVERY);
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", refresh);
    return () => {
      hangUp();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", refresh);
    };
  }, []);

  // While something is wrong, keep trying.
  useEffect(() => {
    if (!problem) return;
    const timer = setInterval(() => void ask.current(), RETRY);
    return () => clearInterval(timer);
  }, [problem]);

  if (!data) return <EmptyState problem={problem} onRetry={() => void ask.current()} />;

  return (
    <ErpContext.Provider value={{ data, change, latest: () => newest.current ?? data, arrived, shown, productDetail, invoiceDetail }}>
      <SavingContext.Provider value={saving}>
        {problem && (
          <p role="status" className="rounded-lg bg-warning-soft px-3 py-2 text-[13px] text-warning">
            No connection right now. You see the last records we got. Trying again...
          </p>
        )}
        {children}
      </SavingContext.Provider>
    </ErpContext.Provider>
  );
}

export function useErp() {
  const context = useContext(ErpContext);
  if (!context) throw new Error("useErp must be used inside ErpProvider.");
  return context;
}
