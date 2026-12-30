"use client";

import { createContext, useContext, useRef, useState, type ReactNode } from "react";
import { updateAlerts } from "@/lib/erp";
import type { ErpData } from "@/lib/types";
import { currentAccount } from "@/lib/accounts";
import { useDetail } from "@/lib/use-detail";

type Change = (data: ErpData) => ErpData;

type Arrived = { logEntry: string | null; alert: boolean };

const ErpContext = createContext<{
  data: ErpData;
  /** Applies a change. Returns a message for the person if a rule blocks it. */
  change: (fn: Change) => string | null;
  /** What has just arrived and has not been shown yet, so it animates once. */
  arrived: Arrived;
  shown: (what: keyof Arrived) => void;
  /** Which product is open on the products page. */
  productDetail: ReturnType<typeof useDetail>;
  /** Which invoice or bill is open, so that an order can link straight to it. */
  invoiceDetail: ReturnType<typeof useDetail>;
} | null>(null);

/**
 * Holds the data in the browser, shared by every page. Refreshing the page
 * puts the sample data back. A database will replace this.
 */
export function ErpProvider({ initial, children }: { initial: ErpData; children: ReactNode }) {
  const [data, setData] = useState(initial);
  // Always the newest data, so that a late action such as Undo never works on old data.
  const latest = useRef(initial);
  const [arrived, setArrived] = useState<Arrived>({ logEntry: null, alert: false });
  const productDetail = useDetail();
  const invoiceDetail = useDetail();

  const shown = (what: keyof Arrived) => setArrived((a) => ({ ...a, [what]: what === "alert" ? false : null }));

  function change(fn: Change) {
    const before = latest.current;
    try {
      const next = updateAlerts(before, fn({ ...before, person: currentAccount()?.name ?? "" }));
      const newest = next.activity[0]?.id;
      const isNewAlert = next.alerts.some((a) => !a.read && !before.alerts.some((old) => old.sku === a.sku && old.level === a.level));
      latest.current = next;
      setData(next);
      setArrived((a) => ({
        logEntry: newest !== before.activity[0]?.id ? newest : a.logEntry,
        alert: isNewAlert || a.alert,
      }));
      return null;
    } catch (error) {
      return error instanceof Error ? error.message : "Something went wrong.";
    }
  }

  return <ErpContext.Provider value={{ data, change, arrived, shown, productDetail, invoiceDetail }}>{children}</ErpContext.Provider>;
}

export function useErp() {
  const context = useContext(ErpContext);
  if (!context) throw new Error("useErp must be used inside ErpProvider.");
  return context;
}
