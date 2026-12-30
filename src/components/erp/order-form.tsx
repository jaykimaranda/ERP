"use client";

import { useState } from "react";
import { Plus, X } from "lucide-react";
import { Form, SelectField, MoneyField, SuggestField, TextField, toMoneyText, toNumber } from "@/components/erp/form";
import { Button } from "@/components/ui/button";
import { createPurchaseOrder, createSalesOrder } from "@/lib/changes";
import { orderTotal, overPromised, promisedOf, stockOf } from "@/lib/erp";
import { formatCount, formatMoney } from "@/lib/format";
import { useErp } from "@/lib/store";

type Draft = { id: number; sku: string; quantity: string; price: string };
const blank = (id: number): Draft => ({ id, sku: "", quantity: "1", price: "" });

/** One form for both directions: selling to a customer or buying from a supplier. */
export function OrderForm({ kind, onDone }: { kind: "sales" | "purchase"; onDone: () => void }) {
  const { data, change } = useErp();
  const selling = kind === "sales";
  const [party, setParty] = useState("");
  const [date, setDate] = useState("");
  const [drafts, setDrafts] = useState([blank(0)]);
  const [error, setError] = useState<string | null>(null);

  const products = data.products.filter((p) => p.active);
  const parties = [...new Set(selling ? data.salesOrders.map((o) => o.customer) : data.purchaseOrders.map((o) => o.supplier))];
  const lines = drafts.filter((d) => d.sku).map((d) => ({ sku: d.sku, quantity: toNumber(d.quantity), price: toNumber(d.price) }));
  const total = orderTotal(lines);
  const short = selling ? overPromised(data, lines) : [];

  function edit(id: number, values: Partial<Draft>) {
    setError(null);
    setDrafts(drafts.map((d) => (d.id === id ? { ...d, ...values } : d)));
  }

  function stockLabel(sku: string) {
    const stock = stockOf(data, sku);
    const promised = selling ? promisedOf(data, sku).quantity : 0;
    if (stock <= 0 || promised === 0) return `${formatCount(stock)} in stock`;
    return `${formatCount(Math.max(0, stock - promised))} free of ${formatCount(stock)}`;
  }

  function pick(id: number, sku: string) {
    const product = products.find((p) => p.sku === sku);
    edit(id, { sku, price: product ? toMoneyText(selling ? product.price : product.cost) : "" });
  }

  async function submit() {
    setError(null);
    const failed = await change(selling
      ? createSalesOrder({ customer: party.trim(), shipBy: date, lines })
      : createPurchaseOrder({ supplier: party.trim(), expected: date, lines }));
    if (failed) setError(failed);
    else onDone();
  }

  return (
    <Form onSubmit={submit} error={error} submitLabel="Create order">
      <div className="grid gap-3 sm:grid-cols-2">
        <SuggestField label={selling ? "Customer" : "Supplier"} value={party} onValue={setParty} suggestions={parties} />
        <TextField label={selling ? "Ship by" : "Expected"} type="date" min={data.today} value={date} onValue={setDate} />
      </div>

      <div className="space-y-3">
        {drafts.map((d, i) => (
          <fieldset key={d.id} className="grid grid-cols-[1fr_1fr_auto] items-end gap-2 rounded-lg border p-3">
            <legend className="sr-only">Product {i + 1}</legend>
            <SelectField
              label="Product" className="col-span-3" placeholder="Choose a product" value={d.sku} onValue={(sku) => pick(d.id, sku)}
              options={products.map((p) => ({ value: p.sku, label: `${p.name} (${stockLabel(p.sku)})` }))}
            />
            <TextField label="Quantity" inputMode="numeric" value={d.quantity} onValue={(quantity) => edit(d.id, { quantity })} />
            <MoneyField label={selling ? "Price each" : "Cost each"} value={d.price} onValue={(price) => edit(d.id, { price })} />
            <Button
              type="button" variant="ghost" size="icon" className="size-11 md:size-8" aria-label={`Remove product ${i + 1}`}
              disabled={drafts.length === 1} onClick={() => setDrafts(drafts.filter((x) => x.id !== d.id))}
            >
              <X />
            </Button>
          </fieldset>
        ))}
        <Button type="button" variant="outline" className="w-full" onClick={() => setDrafts([...drafts, blank(Math.max(...drafts.map((d) => d.id)) + 1)])}>
          <Plus /> Add another product
        </Button>
      </div>

      {short.length > 0 && (
        <div role="status" className="rounded-lg bg-warning-soft p-3 text-[13px] text-warning">
          <p className="font-medium">Not enough stock for every order</p>
          {short.map((s) => (
            <p key={s.sku}>
              {s.name}: {formatCount(s.have)} in stock
              {s.promised.quantity > 0 && `, ${formatCount(s.promised.quantity)} promised to ${s.promised.orders.join(", ")}`}
              , {formatCount(s.need)} needed here
            </p>
          ))}
          <p className="mt-1">You can still save this order and ship it later.</p>
        </div>
      )}
      <p className="flex justify-between border-t pt-3 font-semibold">
        <span>Total</span>
        <span>{Number.isFinite(total) ? formatMoney(total) : "..."}</span>
      </p>
    </Form>
  );
}
