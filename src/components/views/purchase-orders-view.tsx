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
import { movePurchaseOrder } from "@/lib/changes";
import { orderTotal } from "@/lib/erp";
import { daysUntil, formatDay, formatMoney } from "@/lib/format";
import { useErp, useSaving } from "@/lib/store";
import { useDetail } from "@/lib/use-detail";
import type { PurchaseOrder } from "@/lib/types";

const FILTERS = ["All", "Ordered", "Received", "Cancelled"];

export function PurchaseOrdersView() {
  const { data, change, invoiceDetail } = useErp();
  const saving = useSaving();
  const [failed, setFailed] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState(FILTERS[0]);
  const [adding, setAdding] = useState(false);
  const detail = useDetail();

  const orders = data.purchaseOrders
    .filter((o) => matches(search, o.number, o.supplier))
    .filter((o) => filter === "All" || o.status === filter);
  const selected = data.purchaseOrders.find((o) => o.number === detail.id);
  const bill = data.invoices.find((i) => i.order === selected?.number);
  const late = (o: PurchaseOrder) => o.status === "Ordered" && daysUntil(o.expected, data.today) < 0;

  async function move(order: PurchaseOrder, to: PurchaseOrder["status"]) {
    setFailed(null);
    setFailed(await change(movePurchaseOrder(order, to)));
  }

  return (
    <>
      <PageHeader
        title="Purchase orders"
        description="What you ordered from suppliers"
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
          title: o.supplier,
          detail: <>{o.number} · {late(o) ? <span className="text-destructive">Late, {formatDay(o.expected)}</span> : `Expected ${formatDay(o.expected)}`}</>,
          value: formatMoney(orderTotal(o.lines)),
          status: <StatusBadge status={o.status} />,
        })}
        columns={[
          { header: "Order", cell: (o) => o.number },
          { header: "Supplier", cell: (o) => o.supplier },
          { header: "Ordered", cell: (o) => formatDay(o.ordered) },
          { header: "Expected", cell: (o) => late(o) ? <span className="text-destructive">{formatDay(o.expected)}, late</span> : formatDay(o.expected) },
          { header: "Status", cell: (o) => <StatusBadge status={o.status} /> },
          { header: "Total", cell: (o) => formatMoney(orderTotal(o.lines)), right: true },
        ]}
      />

      <DetailSheet
        open={detail.open}
        onOpenChange={detail.setOpen}
        title={selected?.supplier ?? ""}
        description={selected && <><StatusBadge status={selected.status} /> {selected.number}</>}
        actions={selected?.status === "Ordered" && (
          <>
            {failed && <p role="alert" className="text-sm text-destructive">{failed}</p>}
            <p className="text-[13px] text-muted-foreground">Receiving adds these products to stock and creates the bill to pay.</p>
            <Button disabled={saving} onClick={() => move(selected, "Received")}>{saving ? "Saving..." : "Mark as received"}</Button>
            <CancelButton key={selected.number} onConfirm={() => move(selected, "Cancelled")} />
          </>
        )}
      >
        {selected && (
          <>
            <Facts items={[
              ["Ordered", formatDay(selected.ordered)],
              ["Expected", formatDay(selected.expected)],
              ...(bill ? [["Bill", <Link key="b" href="/invoices" onClick={() => { detail.setOpen(false); invoiceDetail.show(bill.number); }} className="text-ring underline underline-offset-2">{bill.number}</Link>] as [string, React.ReactNode]] : []),
            ]} />
            <OrderLines data={data} lines={selected.lines} />
          </>
        )}
      </DetailSheet>

      <FormDialog guard open={adding} onOpenChange={setAdding} title="New purchase order" description="Stock is only added when the order arrives.">
        <OrderForm kind="purchase" onDone={() => { setAdding(false); setSearch(""); setFilter(FILTERS[0]); }} />
      </FormDialog>
    </>
  );
}
