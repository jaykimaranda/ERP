"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Bell } from "lucide-react";
import { DetailSheet } from "@/components/erp/detail-sheet";
import { StatusBadge } from "@/components/erp/status-badge";
import { Button } from "@/components/ui/button";
import { markAlertsRead } from "@/lib/changes";
import { productName, stockOf } from "@/lib/erp";
import { formatCount, formatDay } from "@/lib/format";
import { useErp } from "@/lib/store";

/** The bell in every page header. Tapping a notification opens the product. */
export function Notifications() {
  const { data, change, arrived, shown, productDetail } = useErp();
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const unread = data.alerts.filter((a) => !a.read).length;

  function openProduct(sku: string) {
    void change(markAlertsRead(sku));
    setOpen(false);
    router.push("/products");
    productDetail.show(sku);
  }

  return (
    <>
      <Button
        variant="outline"
        size="icon"
        className="relative size-11 bg-card md:size-8"
        aria-label={unread > 0 ? `Notifications, ${unread} unread` : "Notifications"}
        onClick={() => setOpen(true)}
      >
        <Bell />
        {unread > 0 && (
          <span aria-hidden onAnimationEnd={() => shown("alert")} className={`${arrived.alert ? "animate-pop " : ""}absolute -top-1.5 -right-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-destructive px-1 text-[11px] font-semibold text-white md:-top-2 md:-right-2 md:h-4 md:min-w-4 md:text-[10px]`}>
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </Button>

      <DetailSheet
        open={open}
        onOpenChange={setOpen}
        title="Notifications"
        description="Products that need restocking"
        actions={unread > 0 && (
          <Button variant="outline" onClick={() => void change(markAlertsRead())}>Mark all as read</Button>
        )}
      >
        {data.alerts.length === 0 && <p className="text-muted-foreground">Nothing to restock right now.</p>}
        <ul className="-m-4 divide-y">
          {data.alerts.map((alert) => (
            <li key={alert.sku}>
              <button
                type="button"
                onClick={() => openProduct(alert.sku)}
                className="flex w-full items-start gap-3 px-4 py-3 text-left transition-colors outline-none hover:bg-muted focus-visible:bg-accent active:bg-accent"
              >
                <span className={`mt-1.5 size-2 shrink-0 rounded-full ${alert.read ? "" : "bg-info"}`}>
                  {!alert.read && <span className="sr-only">Unread</span>}
                </span>
                <span className="min-w-0 flex-1">
                  <span className={`block ${alert.read ? "" : "font-semibold"}`}>{productName(data, alert.sku)}</span>
                  <span className="block text-[13px] text-muted-foreground">
                    {formatCount(stockOf(data, alert.sku))} left · {alert.date === data.today ? "Today" : formatDay(alert.date)}{alert.time && `, ${alert.time}`}
                  </span>
                </span>
                <StatusBadge status={alert.level === "out" ? "Out of stock" : "Low stock"} />
              </button>
            </li>
          ))}
        </ul>
      </DetailSheet>
    </>
  );
}
