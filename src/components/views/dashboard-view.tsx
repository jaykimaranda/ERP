"use client";

import Link from "next/link";
import { History } from "lucide-react";
import { ActivityLog } from "@/components/dashboard/activity-log";
import { SalesChart } from "@/components/dashboard/sales-chart";
import { StatCard } from "@/components/dashboard/stat-card";
import { AllDataDownload } from "@/components/erp/all-data-download";
import { PageHeader } from "@/components/erp/page-header";
import { RecordList, type RecordRow } from "@/components/erp/record-list";
import { SectionCard } from "@/components/erp/section-card";
import { Button } from "@/components/ui/button";
import { balanceOf, isDueSoon, orderTotal, shipsSoon, summarize } from "@/lib/erp";
import { daysUntil, formatCount, formatDay, formatLongDay, formatLongMonth, formatMoney, plural } from "@/lib/format";
import { useErp } from "@/lib/store";
import type { Invoice } from "@/lib/types";

function unpaidRows(items: Invoice[], today: string): RecordRow[] {
  return items.map((item) => {
    const days = daysUntil(item.due, today);
    return {
      id: item.number,
      title: item.party,
      detail: item.number,
      value: formatMoney(balanceOf(item)),
      status: days < 0 ? `${plural(-days, "day")} late` : days === 0 ? "Due today" : `Due ${formatDay(item.due)}`,
      tone: days < 0 ? "bad" : isDueSoon(item, today) ? "soon" : undefined,
    };
  });
}

export function DashboardView() {
  const { data } = useErp();
  const { today } = data;
  const s = summarize(data);
  const lastMonthName = formatLongMonth(s.lastMonth.month);
  const salesUp = s.salesChangePercent !== null && s.salesChangePercent >= 0;

  const stockRows: RecordRow[] = s.lowStock.map(({ product, stock, incoming }) => ({
    id: product.sku,
    title: product.name,
    detail: incoming ? `${formatCount(incoming.quantity)} arriving ${formatDay(incoming.arrives)}` : "Nothing on order",
    value: `${formatCount(stock)} left`,
    status: stock <= 0 ? "Out of stock" : `Reorder at ${formatCount(product.reorderAt)}`,
    tone: stock <= 0 ? "bad" : "soon",
  }));

  const orderRows: RecordRow[] = s.openOrders.map((o) => {
    const late = daysUntil(o.shipBy, today) < 0;
    return {
      id: o.number,
      title: o.customer,
      detail: `${o.number} · ${o.status}`,
      value: formatMoney(orderTotal(o.lines)),
      status: late ? `Late, was due ${formatDay(o.shipBy)}` : `Ship by ${formatDay(o.shipBy)}`,
      tone: late ? "bad" : shipsSoon(o, today) ? "soon" : undefined,
    };
  });

  return (
    <>
      <PageHeader
        title="Dashboard"
        description={formatLongDay(today)}
        action={
          <>
            <AllDataDownload />
            {/* The bottom bar on phones is full, so the log opens from here. */}
            <Button variant="outline" className="bg-card md:hidden max-[359px]:w-11 max-[359px]:px-0" nativeButton={false} render={<Link href="/log-activity" aria-label="Log Activity" />}>
              <History /> <span className="max-[359px]:hidden">Log</span>
            </Button>
          </>
        }
      />

      <section aria-label="Key numbers" className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-3 xl:grid-cols-5">
        <StatCard
          className="col-span-2 lg:col-span-1"
          label="Sales this month"
          value={formatMoney(s.thisMonth.sales)}
          note={s.salesChangePercent === null
            ? `No sales in ${lastMonthName}`
            : `${salesUp ? "Up" : "Down"} ${Math.abs(s.salesChangePercent).toFixed(1)}% from ${lastMonthName}`}
          tone={s.salesChangePercent === null ? "neutral" : salesUp ? "good" : "bad"}
        />
        <StatCard
          href="/products"
          label="Low on stock"
          value={plural(s.lowStock.length, "product")}
          note={`${s.outOfStockCount} out of stock`}
          tone={s.outOfStockCount > 0 ? "bad" : s.lowStock.length > 0 ? "soon" : "neutral"}
        />
        <StatCard
          href="/sales-orders"
          label="Open orders"
          value={String(s.openOrders.length)}
          note={`${formatMoney(s.openOrdersTotal)}, ${s.lateOrdersCount} late`}
          tone={s.lateOrdersCount > 0 ? "bad" : "neutral"}
        />
        <StatCard
          href="/invoices"
          label="Customers owe you"
          value={formatMoney(s.customersOwe)}
          note={`${formatMoney(s.customersOverdue)} is late`}
          tone={s.customersOverdue > 0 ? "bad" : "neutral"}
        />
        <StatCard
          href="/invoices"
          label="You owe suppliers"
          value={formatMoney(s.oweSuppliers)}
          note={s.suppliersOverdue > 0 ? `${formatMoney(s.suppliersOverdue)} is late` : `${formatMoney(s.suppliersDueSoon)} due soon`}
          tone={s.suppliersOverdue > 0 ? "bad" : s.suppliersDueSoon > 0 ? "soon" : "neutral"}
        />
      </section>

      <div className="grid gap-3 md:gap-4 lg:grid-cols-3">
        <SectionCard title="Sales by month" aside="Last 6 months" className="lg:col-span-2">
          <div className="p-4">
            <SalesChart data={s.months} />
          </div>
        </SectionCard>
        <SectionCard title="Products low on stock" href="/products">
          <RecordList rows={stockRows} empty="Everything is well stocked." />
        </SectionCard>
      </div>

      <div className="grid gap-3 md:gap-4 lg:grid-cols-3">
        <SectionCard title="Open orders" href="/sales-orders">
          <RecordList rows={orderRows} empty="No orders waiting." />
        </SectionCard>
        <SectionCard title="Customers owe you" href="/invoices">
          <RecordList rows={unpaidRows(s.fromCustomers, today)} empty="All invoices are paid." />
        </SectionCard>
        <SectionCard title="You owe suppliers" href="/invoices">
          <RecordList rows={unpaidRows(s.toSuppliers, today)} empty="No bills to pay." />
        </SectionCard>
      </div>

      <ActivityLog entries={data.activity} today={today} />
    </>
  );
}
