"use client";

import { useState } from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import { DataList } from "@/components/erp/data-list";
import { CancelButton, DetailSheet, Facts } from "@/components/erp/detail-sheet";
import { FormDialog } from "@/components/erp/form";
import { OrderForm } from "@/components/erp/order-form";
import { OrderLines } from "@/components/erp/order-lines";
import { PageHeader } from "@/components/erp/page-header";
import { StatusBadge } from "@/components/erp/status-badge";
import { matches, Toolbar } from "@/components/erp/toolbar";
import { Button } from "@/components/ui/button";
import { moveSalesOrder } from "@/lib/changes";
import { isOpen, nextStatus, orderTotal, overPromised, shipsSoon, shortages } from "@/lib/erp";
import { daysUntil, formatCount, formatDay, formatMoney } from "@/lib/format";
import { useErp, useSaving } from "@/lib/store";
import type { SalesOrder } from "@/lib/types";
import { useDetail } from "@/lib/use-detail";

const FILTERS = ["Open", "New", "Packing", "Ready to ship", "Shipped", "Cancelled", "All"];
const stepLabel: Record<string, string> = {
  Packing: "Start packing",
  "Ready to ship": "Mark ready to ship",
  Shipped: "Mark as shipped",
};

export function SalesOrdersView() {
  const { data, change, invoiceDetail } = useErp();
  const saving = useSaving();
  const [failed, setFailed] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState(FILTERS[0]);
  const [adding, setAdding] = useState(false);
  const detail = useDetail();

  const orders = data.salesOrders
    .filter((o) => matches(search, o.number, o.customer))
    .filter((o) => filter === "All" || (filter === "Open" ? isOpen(o) : o.status === filter));
  const selected = data.salesOrders.find((o) => o.number === detail.id);
  const next = selected && nextStatus[selected.status];
  const short = selected && next ? shortages(data, selected.lines) : [];
  // Enough for this order, but not for the other open orders as well.
  const shared = selected && next ? overPromised(data, selected.lines, selected.number).filter((s) => s.need <= s.have) : [];
  const invoice = data.invoices.find((i) => i.order === selected?.number);
  const late = (o: { shipBy: string }) => daysUntil(o.shipBy, data.today) < 0;

  async function move(order: SalesOrder, to: SalesOrder["status"]) {
    setFailed(null);
    setFailed(await change(moveSalesOrder(order, to)));
  }

  return (
    <>
      <PageHeader
        title="Sales orders"
        description="What customers ordered from you"
        action={<Button onClick={() => setAdding(true)}><Plus /> New</Button>}
      />
      <Toolbar search={search} onSearch={setSearch} placeholder="Search orders" filter={filter} onFilter={setFilter} options={FILTERS} filterLabel="Show" />
      <DataList
        items={orders}
        resetKey={`${search}|${filter}`}
        getKey={(o) => o.number}
        onOpen={(o) => { setFailed(null); detail.show(o.number); }}
        empty="No orders match."
        phone={(o) => ({
          title: o.customer,
          detail: isOpen(o) && late(o)
            ? <>{o.number} · <span className="text-destructive">Late, {formatDay(o.shipBy)}</span></>
            : <>{o.number} · <span className={shipsSoon(o, data.today) ? "text-warning" : ""}>Ship by {formatDay(o.shipBy)}</span></>,
          value: formatMoney(orderTotal(o.lines)),
          status: <StatusBadge status={o.status} />,
        })}
        columns={[
          { header: "Order", cell: (o) => o.number },
          { header: "Customer", cell: (o) => o.customer },
          { header: "Ordered", cell: (o) => formatDay(o.ordered) },
          { header: "Ship by", cell: (o) => isOpen(o) && late(o) ? <span className="text-destructive">{formatDay(o.shipBy)}, late</span> : <span className={shipsSoon(o, data.today) ? "text-warning" : ""}>{formatDay(o.shipBy)}</span> },
          { header: "Status", cell: (o) => <StatusBadge status={o.status} /> },
          { header: "Total", cell: (o) => formatMoney(orderTotal(o.lines)), right: true },
        ]}
      />

      <DetailSheet
        open={detail.open}
        onOpenChange={detail.setOpen}
        title={selected?.customer ?? ""}
        description={selected && <><StatusBadge status={selected.status} /> {selected.number}</>}
        actions={selected && next && (
          <>
            {failed && <p role="alert" className="text-sm text-destructive">{failed}</p>}
            {next === "Shipped" && short.length === 0 && (
              <p className="text-[13px] text-muted-foreground">Shipping takes these products out of stock and creates the invoice.</p>
            )}
            <Button
              disabled={saving || (next === "Shipped" && short.length > 0)}
              onClick={() => move(selected, next)}
            >
              {saving ? "Saving..." : stepLabel[next]}
            </Button>
            <CancelButton key={selected.number} onConfirm={() => move(selected, "Cancelled")} />
          </>
        )}
      >
        {selected && (
          <>
            <Facts items={[
              ["Ordered", formatDay(selected.ordered)],
              ["Ship by", formatDay(selected.shipBy)],
              ...(invoice ? [["Invoice", <Link key="i" href="/invoices" onClick={() => { detail.setOpen(false); invoiceDetail.show(invoice.number); }} className="text-ring underline underline-offset-2">{invoice.number}</Link>] as [string, React.ReactNode]] : []),
            ]} />
            {short.length > 0 && (
              <div className="rounded-lg bg-destructive-soft p-3 text-[13px] text-destructive">
                <p className="font-medium">Not enough stock to ship</p>
                {short.map((s) => <p key={s.sku}>{s.name}: {formatCount(s.have)} in stock, {formatCount(s.need)} needed</p>)}
              </div>
            )}
            {shared.length > 0 && (
              <div className="rounded-lg bg-warning-soft p-3 text-[13px] text-warning">
                <p className="font-medium">Other orders need this stock too</p>
                {shared.map((s) => (
                  <p key={s.sku}>
                    {s.name}: {formatCount(s.have)} in stock, {formatCount(s.need)} needed here, {formatCount(s.promised.quantity)} promised to {s.promised.orders.join(", ")}
                  </p>
                ))}
              </div>
            )}
            <OrderLines data={data} lines={selected.lines} />
          </>
        )}
      </DetailSheet>

      <FormDialog guard open={adding} onOpenChange={setAdding} title="New sales order" description="Stock is only taken out when the order ships.">
        <OrderForm kind="sales" onDone={() => { setAdding(false); setSearch(""); setFilter("Open"); }} />
      </FormDialog>
    </>
  );
}
