"use client";

import { useState } from "react";
import { Toast } from "@base-ui/react/toast";
import { Archive, ArchiveRestore, PackagePlus, Pencil, Plus, Trash2 } from "lucide-react";
import { Confirm, type Question } from "@/components/erp/confirm";
import { DataList } from "@/components/erp/data-list";
import { DetailSection, DetailSheet, Facts } from "@/components/erp/detail-sheet";
import { Form, FormDialog, SelectField, ChoiceField, TextField, MoneyField, toMoneyText, toNumber } from "@/components/erp/form";
import { PageHeader } from "@/components/erp/page-header";
import { ProductsDownload } from "@/components/erp/products-download";
import { RowMenu, type MenuAction } from "@/components/erp/row-menu";
import { StatusBadge } from "@/components/erp/status-badge";
import { matches, Toolbar } from "@/components/erp/toolbar";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { addProduct, adjustStock, changePrices, deleteProduct, editProduct, setArchived, type Change } from "@/lib/changes";
import {
  checkCorrection, checkPrices, checkProduct, describePrices, doubtsAboutProduct, isLargeCorrection, isLow, isUsed, openOrdersWith, productName, stockOf,
  type Prices,
} from "@/lib/erp";
import { formatCount, formatDay, formatMoney, plural } from "@/lib/format";
import { useErp } from "@/lib/store";
import type { ErpData, Product } from "@/lib/types";
import { useAccount } from "@/lib/use-account";

const FILTERS = ["All", "Low stock", "Out of stock", "Archived"];
const NOTHING: Record<string, string> = {
  All: "No products yet.", "Low stock": "Nothing is low on stock.", "Out of stock": "Nothing is out of stock.", Archived: "No archived products.",
};

function stockStatus(data: ErpData, product: Product) {
  if (!product.active) return "Archived";
  if (stockOf(data, product.sku) <= 0) return "Out of stock";
  return isLow(data, product) ? "Low stock" : "In stock";
}

const signed = (change: number) => `${change > 0 ? "+" : ""}${formatCount(change)}`;

const REORDER_TIP = "When stock gets this low, we'll mark it Low stock and alert you, so you can buy more in time.";

/** What the message after saving says, and how to take the change back. */
type Saved = { description: string; undo: Change };

export function ProductsView() {
  // Shared, so that a notification can open a product from any page.
  const { data, change, productDetail: detail } = useErp();
  const isAdmin = useAccount()?.role === "admin";
  const toast = Toast.useToastManager();
  const [changedSku, setChangedSku] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState(FILTERS[0]);
  const [dialog, setDialog] = useState<"add" | "edit" | "stock" | null>(null);
  const [question, setQuestion] = useState<Question | null>(null);
  const [asking, setAsking] = useState(false);
  const selected = data.products.find((p) => p.sku === detail.id);

  const products = data.products
    .filter((p) => matches(search, p.name, p.sku, p.category))
    .filter((p) => {
      const status = stockStatus(data, p);
      if (filter === "All") return status !== "Archived";
      return status === filter || (filter === "Low stock" && status === "Out of stock");
    })
    .sort((a, b) => a.name.localeCompare(b.name));
  const archivedMatches = filter !== "Archived" && search.trim()
    ? data.products.filter((p) => !p.active && matches(search, p.name, p.sku, p.category)).length
    : 0;
  const movements = data.movements.toReversed();
  const closeDialog = () => setDialog(null);

  /** Back to the list, with the row marked and a message that can undo it. */
  function updated({ sku, name }: Product, { description, undo }: Saved) {
    closeDialog();
    detail.setOpen(false);
    setChangedSku(sku);
    const id = toast.add({
      title: `${name} updated`,
      description,
      actionProps: {
        children: "Undo",
        onClick: async () => {
          toast.close(id);
          const failed = await change(undo);
          if (!failed) setChangedSku(sku);
          toast.add({ title: failed ? "Couldn't undo" : `${name}: change undone`, description: failed ?? undefined });
        },
      },
    });
  }

  function ask(next: Question) {
    setQuestion(next);
    setAsking(true);
  }

  /** Says why, when something without a form of its own couldn't be saved. */
  async function saved(next: Change) {
    const failed = await change(next);
    if (failed) toast.add({ title: "Not saved", description: failed });
    return !failed;
  }

  async function restore({ id, sku, name }: Product) {
    if (!(await saved(setArchived(id, false)))) return;
    detail.setOpen(false);
    setChangedSku(sku);
    toast.add({ title: `${name} restored`, description: "It is back in the list." });
  }

  function archive(product: Product) {
    const { sku, name } = product;
    const orders = openOrdersWith(data, sku);
    const stock = stockOf(data, sku);
    if (orders.length > 0) {
      return ask({
        title: `${name} can't be archived yet`,
        text: `It is on ${orders.length === 1 ? "an open order" : "open orders"}: ${orders.join(", ")}. Finish or cancel ${orders.length === 1 ? "it" : "them"} first.`,
        no: "OK",
      });
    }
    const go = async () => {
      if (!(await saved(setArchived(product.id, true)))) return;
      const id = toast.add({
        title: `${name} archived`,
        description: "Find it under the Archived filter.",
        actionProps: { children: "Undo", onClick: () => { toast.close(id); void restore(product); } },
      });
    };
    if (stock === 0) return void go();
    ask({
      title: `Archive ${name}?`, text: `There are still ${formatCount(stock)} in stock. The number is kept, but the product is hidden.`,
      no: "Keep it", yes: "Archive", onYes: () => void go(),
    });
  }

  function remove({ id, name }: Product) {
    ask({
      title: `Delete ${name}?`, text: "It was never used in an order or a stock change. This can't be undone.",
      no: "Keep it", yes: "Delete", destructive: true,
      onYes: async () => {
        if (await saved(deleteProduct(id))) toast.add({ title: `${name} deleted` });
      },
    });
  }

  function menuFor(product: Product): MenuAction[] {
    const open = (next: "edit" | "stock") => () => { detail.select(product.sku); setDialog(next); };
    const actions: MenuAction[] = product.active
      ? [
          { label: "Edit", icon: Pencil, onSelect: open("edit") },
          { label: isAdmin ? "Update stock or price" : "Update stock", icon: PackagePlus, onSelect: open("stock") },
        ]
      : [];
    // The backend refuses these for staff too.
    if (!isAdmin) return actions;
    actions.push(product.active
      ? { label: "Archive", icon: Archive, onSelect: () => archive(product) }
      : { label: "Restore", icon: ArchiveRestore, onSelect: () => void restore(product) });
    if (!isUsed(data, product.sku)) actions.push({ label: "Delete", icon: Trash2, onSelect: () => remove(product), destructive: true });
    return actions;
  }

  return (
    <>
      <PageHeader
        title="Products"
        description="Items and stock"
        action={<>{isAdmin && <ProductsDownload />}<Button onClick={() => setDialog("add")}><Plus /> Add</Button></>}
      />

      <Tabs defaultValue="products" className="gap-3">
        <TabsList className="w-full bg-border md:w-fit">
          <TabsTrigger value="products" className="md:px-4">Products</TabsTrigger>
          <TabsTrigger value="movements" className="md:px-4">Stock history</TabsTrigger>
        </TabsList>

        <TabsContent value="products" className="space-y-3">
          <Toolbar search={search} onSearch={setSearch} placeholder="Search products" filter={filter} onFilter={setFilter} options={FILTERS} filterLabel="Show" />
          <DataList
            items={products}
            resetKey={`${search}|${filter}`}
            getKey={(p) => p.sku}
            onOpen={(p) => detail.show(p.sku)}
            highlight={{ key: changedSku, as: "changed", onShown: () => setChangedSku(null) }}
            menu={(p) => { const actions = menuFor(p); return actions.length > 0 && <RowMenu label={`Actions for ${p.name}`} actions={actions} />; }}
            empty={
              <div className="space-y-3">
                <p>{search.trim() ? `No products match "${search.trim()}"${filter === "All" ? "" : ` under ${filter}`}.` : NOTHING[filter]}</p>
                {archivedMatches > 0 && (
                  <Button variant="outline" className="mr-2" onClick={() => setFilter("Archived")}>Show {plural(archivedMatches, "archived match", "archived matches")}</Button>
                )}
                {(search || filter !== "All") && (
                  <Button variant="outline" onClick={() => { setSearch(""); setFilter("All"); }}>Show all products</Button>
                )}
              </div>
            }
            phone={(p) => ({
              title: p.name,
              detail: `${p.sku} · ${formatMoney(p.price)}`,
              value: `${formatCount(stockOf(data, p.sku))} left`,
              status: <StatusBadge status={stockStatus(data, p)} />,
            })}
            columns={[
              { header: "Product", cell: (p) => p.name },
              { header: "SKU", cell: (p) => p.sku },
              { header: "Category", cell: (p) => p.category, extra: true },
              { header: "Cost", cell: (p) => formatMoney(p.cost), right: true, extra: true },
              { header: "Price", cell: (p) => formatMoney(p.price), right: true },
              { header: "In stock", cell: (p) => formatCount(stockOf(data, p.sku)), right: true },
              { header: "Reorder at", tip: REORDER_TIP, cell: (p) => formatCount(p.reorderAt), right: true, extra: true },
              { header: "Status", cell: (p) => <StatusBadge status={stockStatus(data, p)} /> },
            ]}
          />
        </TabsContent>

        <TabsContent value="movements">
          <DataList
            items={movements}
            getKey={(m) => m.id}
            empty="No stock has moved yet."
            phone={(m) => ({
              title: productName(data, m.sku),
              detail: `${m.type} · ${m.note}`,
              value: signed(m.change),
              status: <span className="text-[13px] text-muted-foreground">{formatDay(m.date)}</span>,
            })}
            columns={[
              { header: "Product", cell: (m) => <span className="font-medium">{productName(data, m.sku)}</span> },
              { header: "Type", cell: (m) => m.type },
              { header: "Change", cell: (m) => signed(m.change), right: true },
              { header: "Order or reason", cell: (m) => m.note },
              { header: "Person", cell: (m) => m.person },
              { header: "Date", cell: (m) => formatDay(m.date) },
            ]}
          />
        </TabsContent>
      </Tabs>

      <DetailSheet
        open={detail.open && !!selected}
        onOpenChange={detail.setOpen}
        title={selected?.name ?? ""}
        description={selected && <><StatusBadge status={stockStatus(data, selected)} /> {selected.sku}</>}
        actions={selected && !selected.active ? isAdmin && <Button onClick={() => void restore(selected)}>Restore</Button> : (
          <div className="grid grid-cols-[auto_1fr] gap-2 sm:grid-cols-2">
            <Button variant="outline" onClick={() => setDialog("edit")}>Edit product</Button>
            <Button onClick={() => setDialog("stock")}>{isAdmin ? "Update stock or price" : "Update stock"}</Button>
          </div>
        )}
      >
        {selected && (
          <>
            <Facts items={[
              ["In stock", `${formatCount(stockOf(data, selected.sku))} ${selected.unit === "each" ? "" : selected.unit}`],
              ["Reorder at", formatCount(selected.reorderAt), REORDER_TIP],
              ["Selling price", formatMoney(selected.price)],
              ["Cost price", formatMoney(selected.cost)],
              ["Category", selected.category || "None"],
              ["Unit", selected.unit],
            ]} />
            <DetailSection title="Stock history">
              <ul className="divide-y">
                {movements.filter((m) => m.sku === selected.sku).map((m) => (
                  <li key={m.id} className="flex justify-between gap-4 py-2.5">
                    <div>
                      <p>{m.type}, {m.note}</p>
                      <p className="text-[13px] text-muted-foreground">{formatDay(m.date)} by {m.person}</p>
                    </div>
                    <p className="font-medium tabular-nums">{signed(m.change)}</p>
                  </li>
                ))}
              </ul>
            </DetailSection>
          </>
        )}
      </DetailSheet>

      <FormDialog guard open={dialog === "add"} onOpenChange={closeDialog} title="Add product" description="Stock starts at 0. Receive an order or update the stock to add some.">
        <ProductForm onDone={(sku) => { closeDialog(); detail.show(sku); }} />
      </FormDialog>
      {selected && (
        <>
          <FormDialog guard open={dialog === "edit"} onOpenChange={closeDialog} title="Edit product" description={`${isAdmin ? "To change a price, use Update stock or price, so the reason is kept." : "Only admins can change a price."} The SKU can't change.`}>
            <ProductForm product={selected} onDone={() => { closeDialog(); setChangedSku(selected.sku); }} />
          </FormDialog>
          <FormDialog guard open={dialog === "stock"} onOpenChange={closeDialog} title={isAdmin ? "Update stock or price" : "Update stock"} description={`${selected.name}: ${formatCount(stockOf(data, selected.sku))} in stock, sells for ${formatMoney(selected.price)}`}>
            <UpdateForm product={selected} withPrices={isAdmin} onDone={(saved) => updated(selected, saved)} />
          </FormDialog>
        </>
      )}
      <Confirm open={asking} onClose={() => setAsking(false)} question={question} />
    </>
  );
}

const UNITS = ["each", "pair", "set", "pack", "box", "bottle", "roll", "kg", "g", "liter", "meter"];

function ProductForm({ product: current, onDone }: { product?: Product; onDone: (sku: string) => void }) {
  const { data, change } = useErp();
  // As it was when the form opened. New data doesn't replace what someone is typing.
  const [product] = useState(current);
  const [name, setName] = useState(product?.name ?? "");
  const [sku, setSku] = useState(product?.sku ?? "");
  const [category, setCategory] = useState(product?.category ?? "");
  const [unit, setUnit] = useState(product?.unit ?? "each");
  const [cost, setCost] = useState(product ? toMoneyText(product.cost) : "");
  const [price, setPrice] = useState(product ? toMoneyText(product.price) : "");
  const [reorderAt, setReorderAt] = useState(String(product?.reorderAt ?? "0"));
  const [tried, setTried] = useState(false);
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const used = (key: "category" | "unit") => [...new Set(data.products.map((p) => p[key]))].filter(Boolean).sort();
  const units = [...new Set([...UNITS, ...used("unit")])];

  const next: Omit<Product, "id"> = {
    name: name.trim(), sku: sku.trim().toUpperCase(), category: category.trim(), unit: unit.trim(),
    cost: toNumber(cost), price: toNumber(price), reorderAt: toNumber(reorderAt || "0"), active: product?.active ?? true,
  };
  const problems = checkProduct(data, next, product?.sku);
  if (!price.trim()) problems.price = "Enter a selling price.";
  if (!cost.trim()) problems.cost = "Enter a cost price.";
  // Messages wait until the first try, then follow what is typed.
  const shown = tried ? problems : {};
  const doubts = doubtsAboutProduct(data, next, product?.sku);

  async function save() {
    const failed = await change(product ? editProduct(product, next) : addProduct(next));
    if (failed) setError(failed);
    else onDone(next.sku);
  }

  function submit() {
    setTried(true);
    setError(null);
    if (Object.keys(problems).length > 0) return;
    if (doubts.length > 0) setAsking(true);
    else void save();
  }

  return (
    <Form ownMessages onSubmit={submit} error={error} submitLabel={product ? "Save changes" : "Add product"}>
      <div className="grid grid-cols-2 gap-3">
        <TextField className="col-span-2" label="Name" value={name} onValue={setName} error={shown.name} required />
        <TextField label="SKU (product code)" value={sku} onValue={setSku} error={shown.sku} disabled={!!product} required />
        <ChoiceField label="Category" value={category} onValue={setCategory} options={used("category")} />
        {!product && (
          <>
            <MoneyField label="Selling price" value={price} onValue={setPrice} error={shown.price} required />
            <MoneyField label="Cost price" value={cost} onValue={setCost} error={shown.cost} required />
          </>
        )}
        <ChoiceField label="Unit" value={unit} onValue={setUnit} options={units} />
        <TextField label="Reorder at" tip={REORDER_TIP} inputMode="numeric" value={reorderAt} onValue={setReorderAt} error={shown.reorderAt} />
      </div>
      {!product && <LossWarning price={price} cost={cost} />}
      <Confirm
        open={asking}
        onClose={() => setAsking(false)}
        question={{ title: "Is that right?", text: doubts.join(" "), no: "Go back", yes: product ? "Save anyway" : "Add anyway", onYes: () => void save() }}
      />
    </Form>
  );
}

function LossWarning({ price, cost }: { price: string; cost: string }) {
  if (!(toNumber(price) < toNumber(cost))) return null;
  return <p className="text-[13px] text-warning">The selling price is lower than the cost, so you would lose money on each sale.</p>;
}

const CHANGES = [
  { value: "remove", label: "Remove stock" },
  { value: "add", label: "Add stock" },
  { value: "price", label: "Change price" },
];

/** One place for the changes that need a reason: stock and prices. */
function UpdateForm({ product, withPrices, onDone }: { product: Product; withPrices: boolean; onDone: (saved: Saved) => void }) {
  const { data, change, latest } = useErp();
  const { id, sku } = product;
  // The backend stops the change if someone else changed the price since then.
  const [seen] = useState<Prices>(product);
  const stock = stockOf(data, sku);
  const [kind, setKind] = useState(CHANGES[0].value);
  const [quantity, setQuantity] = useState("");
  const [price, setPrice] = useState(toMoneyText(product.price));
  const [cost, setCost] = useState(toMoneyText(product.cost));
  const [reasonText, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const [asking, setAsking] = useState(false);

  const pricing = kind === "price";
  const reason = reasonText.trim();
  // A minus sign is never right here, because Change already says add or remove.
  const typed = toNumber(quantity) > 0 ? toNumber(quantity) : NaN;
  const amount = kind === "add" ? typed : -typed;
  const prices = { price: toNumber(price), cost: toNumber(cost) };

  const stockProblems = pricing ? {} : checkCorrection(data, sku, amount, reason);
  if (!pricing && !quantity.trim()) stockProblems.quantity = "Enter a quantity.";
  const priceProblems = pricing ? checkPrices(seen, prices, reason) : {};
  if (pricing && !price.trim()) priceProblems.price = "Enter a selling price.";
  if (pricing && !cost.trim()) priceProblems.cost = "Enter a cost price.";
  const problems = { ...stockProblems, ...priceProblems };
  const shown: typeof problems = tried ? problems : {};

  const doubt = !pricing && isLargeCorrection(data, sku, amount) && `This adds ${formatCount(amount)}. You have ${formatCount(stock)} now.`;

  async function save() {
    const failed = await change(pricing ? changePrices(id, seen, prices, reason) : adjustStock(id, amount, reason));
    if (failed) return setError(failed);
    // Undo is a change of its own, so the history and the log stay complete.
    onDone(pricing
      ? { description: describePrices(seen, prices), undo: changePrices(id, prices, seen, `Undo: ${reason}`) }
      : { description: `In stock: ${formatCount(stockOf(latest(), sku) - amount)} → ${formatCount(stockOf(latest(), sku))}`, undo: adjustStock(id, -amount, `Undo: ${reason}`) });
  }

  function submit() {
    setTried(true);
    setError(null);
    if (Object.keys(problems).length > 0) return;
    if (doubt) setAsking(true);
    else void save();
  }

  return (
    <Form ownMessages onSubmit={submit} error={error} submitLabel={pricing ? "Save new price" : "Save stock change"}>
      <div className="grid grid-cols-2 gap-3">
        <SelectField
          className={pricing ? "col-span-2" : ""} label="Change" value={kind} options={withPrices ? CHANGES : CHANGES.filter((c) => c.value !== "price")}
          onValue={(next) => { setKind(next); setTried(false); setError(null); }}
        />
        {pricing ? (
          <>
            <MoneyField label="Selling price" value={price} onValue={setPrice} error={shown.price} required />
            <MoneyField label="Cost price" value={cost} onValue={setCost} error={shown.cost} required />
          </>
        ) : (
          <TextField label="Quantity" inputMode="numeric" value={quantity} onValue={setQuantity} error={shown.quantity} required />
        )}
        <TextField
          className="col-span-2" label="Reason" value={reasonText} onValue={setReason} error={shown.reason} required
          placeholder={pricing ? "For example, supplier raised the cost" : "For example, damaged or recounted"}
        />
      </div>
      <div aria-live="polite" className="space-y-1 rounded-md bg-secondary px-3 py-2.5">
        {pricing ? (
          <>
            <Preview label="Selling price" before={formatMoney(seen.price)} after={!priceProblems.price && formatMoney(prices.price)} />
            <Preview label="Cost price" before={formatMoney(seen.cost)} after={!priceProblems.cost && formatMoney(prices.cost)} />
          </>
        ) : (
          <Preview label="In stock after saving" before={formatCount(stock)} after={!stockProblems.quantity && formatCount(stock + amount)} />
        )}
      </div>
      {pricing && <LossWarning price={price} cost={cost} />}
      <Confirm
        open={asking}
        onClose={() => setAsking(false)}
        question={{ title: "Is that right?", text: doubt || "", no: "Go back", yes: "Yes, save it", onYes: () => void save() }}
      />
    </Form>
  );
}

/** Shows "15 → 20", or only the first number while nothing valid has changed. */
function Preview({ label, before, after }: { label: string; before: string; after: string | false }) {
  return (
    <p className="flex items-center justify-between gap-3">
      <span className="text-[13px] text-muted-foreground">{label}</span>
      <span className="text-base font-semibold tabular-nums">{after && after !== before ? `${before} → ${after}` : before}</span>
    </p>
  );
}
