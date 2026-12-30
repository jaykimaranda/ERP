"use client";

import { useState } from "react";
import { DataList } from "@/components/erp/data-list";
import { DetailSection, DetailSheet, Facts } from "@/components/erp/detail-sheet";
import { Form, FormDialog, MoneyField, SelectField, toMoneyText, toNumber } from "@/components/erp/form";
import { PageHeader } from "@/components/erp/page-header";
import { StatusBadge } from "@/components/erp/status-badge";
import { matches, Toolbar } from "@/components/erp/toolbar";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { recordPayment } from "@/lib/changes";
import { balanceOf, invoiceStatus, isDueSoon, summarize } from "@/lib/erp";
import { formatDay, formatMoney } from "@/lib/format";
import { useErp } from "@/lib/store";
import type { Invoice } from "@/lib/types";

const FILTERS = ["To pay", "Late", "Paid", "All"];
const METHODS = ["Bank transfer", "Cash", "Card"];

export function InvoicesView() {
  const { data, invoiceDetail: detail } = useErp();
  const [kind, setKind] = useState<Invoice["kind"]>("customer");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState(FILTERS[0]);
  const [paying, setPaying] = useState(false);
  const s = summarize(data);

  const status = (i: Invoice) => invoiceStatus(i, data.today);
  const invoices = data.invoices
    .filter((i) => i.kind === kind && matches(search, i.number, i.party, i.order))
    .filter((i) => filter === "All" || (filter === "To pay" ? balanceOf(i) > 0 : status(i) === filter))
    .sort((a, b) => a.due.localeCompare(b.due));
  const selected = data.invoices.find((i) => i.number === detail.id);
  // Opened from an order: show the matching side behind the panel.
  const [lastOpened, setLastOpened] = useState<string | null>(null);
  if (detail.id !== lastOpened) {
    setLastOpened(detail.id);
    if (selected) setKind(selected.kind);
  }
  const fromCustomer = kind === "customer";

  return (
    <>
      <PageHeader title="Invoices" description="Money coming in and going out" />

      <Tabs value={kind} onValueChange={(value) => setKind(value as Invoice["kind"])}>
        <TabsList className="w-full bg-border md:w-fit">
          <TabsTrigger value="customer" className="md:px-4">Customers owe you</TabsTrigger>
          <TabsTrigger value="supplier" className="md:px-4">You owe suppliers</TabsTrigger>
        </TabsList>
      </Tabs>

      <div className="flex items-baseline gap-2">
        <p className="text-2xl font-semibold tracking-tight">{formatMoney(fromCustomer ? s.customersOwe : s.oweSuppliers)}</p>
        <p className="text-[13px] text-muted-foreground">
          {fromCustomer ? `still to come in, ${formatMoney(s.customersOverdue)} late` : `still to pay, ${formatMoney(s.suppliersDueSoon)} within 7 days`}
        </p>
      </div>

      <Toolbar search={search} onSearch={setSearch} placeholder={fromCustomer ? "Search invoices" : "Search bills"} filter={filter} onFilter={setFilter} options={FILTERS} filterLabel="Show" />
      <DataList
        items={invoices}
        resetKey={`${kind}|${search}|${filter}`}
        getKey={(i) => i.number}
        onOpen={(i) => detail.show(i.number)}
        empty={fromCustomer ? "No invoices match." : "No bills match."}
        phone={(i) => ({
          title: i.party,
          detail: <>{i.number} · <span className={isDueSoon(i, data.today) ? "text-warning" : ""}>Due {formatDay(i.due)}</span></>,
          value: formatMoney(balanceOf(i) || i.total),
          status: <StatusBadge status={status(i)} />,
        })}
        columns={[
          { header: fromCustomer ? "Invoice" : "Bill", cell: (i) => i.number },
          { header: fromCustomer ? "Customer" : "Supplier", cell: (i) => i.party },
          { header: "Order", cell: (i) => i.order },
          { header: "Due", cell: (i) => <span className={isDueSoon(i, data.today) ? "text-warning" : ""}>{formatDay(i.due)}</span> },
          { header: "Status", cell: (i) => <StatusBadge status={status(i)} /> },
          { header: "Total", cell: (i) => formatMoney(i.total), right: true },
          { header: "Left to pay", cell: (i) => formatMoney(balanceOf(i)), right: true },
        ]}
      />

      <DetailSheet
        open={detail.open}
        onOpenChange={detail.setOpen}
        title={selected?.party ?? ""}
        description={selected && <><StatusBadge status={status(selected)} /> {selected.number}</>}
        actions={selected && balanceOf(selected) > 0 && <Button onClick={() => setPaying(true)}>Record payment</Button>}
      >
        {selected && (
          <>
            <Facts items={[
              ["Total", formatMoney(selected.total)],
              ["Left to pay", formatMoney(balanceOf(selected))],
              ["Issued", formatDay(selected.issued)],
              ["Due", formatDay(selected.due)],
              ["Order", selected.order],
            ]} />
            <DetailSection title="Payments">
              {selected.payments.length === 0 && <p className="text-muted-foreground">No payments yet.</p>}
              <ul className="divide-y">
                {selected.payments.map((p, n) => (
                  <li key={n} className="flex justify-between gap-4 py-2.5">
                    <p>{formatDay(p.date)}, {p.method}</p>
                    <p className="font-medium tabular-nums">{formatMoney(p.amount)}</p>
                  </li>
                ))}
              </ul>
            </DetailSection>
          </>
        )}
      </DetailSheet>

      {selected && (
        <FormDialog open={paying} onOpenChange={setPaying} title="Record payment" description={`${selected.party}, ${selected.number}. This only keeps a record, it doesn't move money.`}>
          <PaymentForm invoice={selected} onDone={() => setPaying(false)} />
        </FormDialog>
      )}
    </>
  );
}

function PaymentForm({ invoice, onDone }: { invoice: Invoice; onDone: () => void }) {
  const { change } = useErp();
  const [amount, setAmount] = useState(toMoneyText(balanceOf(invoice)));
  const [method, setMethod] = useState(METHODS[0]);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setError(null);
    const failed = await change(recordPayment(invoice, toNumber(amount), method));
    if (failed) setError(failed);
    else onDone();
  }

  return (
    <Form onSubmit={submit} error={error} submitLabel="Save payment">
      <div className="grid grid-cols-2 gap-3">
        <MoneyField label="Amount" value={amount} onValue={setAmount} required />
        <SelectField label="Paid by" value={method} onValue={setMethod} options={METHODS.map((m) => ({ value: m, label: m }))} />
      </div>
    </Form>
  );
}
