// The business rules. Every function takes the data and returns new data, so
// they can move to a server later without changing the screens.
import { addDays, daysUntil, formatCount, formatMoney, monthsBefore } from "@/lib/format";
import type {
  Activity, ErpData, Invoice, Line, Movement, Product, ProductChange, PurchaseOrder, SalesOrder, SalesStatus,
} from "@/lib/types";

/** Until there is a login, changes made in the app are logged as "You". */
export const CURRENT_PERSON = "You";
const CUSTOMER_TERMS_DAYS = 14;
const SUPPLIER_TERMS_DAYS = 30;

// Money is always added up in whole cents, because adding decimals such as
// 0.1 + 0.2 gives tiny errors on a computer.
const toCents = (amount: number) => Math.round(amount * 100);
const sum = (amounts: number[]) => amounts.reduce((total, n) => total + toCents(n), 0) / 100;

/** 0 or more, with at most two decimals. */
const isMoney = (n: number) => Number.isFinite(n) && n >= 0 && Math.abs(n * 100 - toCents(n)) < 1e-6;

// ---------- Reading ----------

export const orderTotal = (lines: Line[]) => lines.reduce((total, l) => total + l.quantity * toCents(l.price), 0) / 100;

export const stockOf = (data: ErpData, sku: string) =>
  data.movements.reduce((total, m) => (m.sku === sku ? total + m.change : total), 0);

export const productName = (data: ErpData, sku: string) =>
  data.products.find((p) => p.sku === sku)?.name ?? sku;

export const isLow = (data: ErpData, product: Product) =>
  product.active && stockOf(data, product.sku) <= product.reorderAt;

export const isOpen = (order: SalesOrder) => order.status !== "Shipped" && order.status !== "Cancelled";

export const balanceOf = (invoice: Invoice) =>
  sum([invoice.total, ...invoice.payments.map((p) => -p.amount)]);

export const isLate = (invoice: Invoice, today: string) =>
  balanceOf(invoice) > 0 && daysUntil(invoice.due, today) < 0;

const SOON_DAYS = 7;
/** A bill we should pay soon. Customer invoices need nothing from us until they are late. */
export const isDueSoon = (invoice: Invoice, today: string) =>
  invoice.kind === "supplier" && balanceOf(invoice) > 0 && !isLate(invoice, today) && daysUntil(invoice.due, today) <= SOON_DAYS;

/** An order that should ship today or tomorrow. */
export const shipsSoon = (order: SalesOrder, today: string) =>
  isOpen(order) && [0, 1].includes(daysUntil(order.shipBy, today));

export type InvoiceStatus = "Paid" | "Late" | "Part paid" | "Unpaid";
export function invoiceStatus(invoice: Invoice, today: string): InvoiceStatus {
  if (balanceOf(invoice) <= 0) return "Paid";
  if (isLate(invoice, today)) return "Late";
  return invoice.payments.length > 0 ? "Part paid" : "Unpaid";
}

const quantityOf = (lines: Line[], sku: string) =>
  lines.reduce((total, l) => (l.sku === sku ? total + l.quantity : total), 0);

/** What other open orders will take out of stock when they ship. */
export function promisedOf(data: ErpData, sku: string, exceptOrder?: string) {
  const orders = data.salesOrders.filter((o) => isOpen(o) && o.number !== exceptOrder && quantityOf(o.lines, sku) > 0);
  return { quantity: orders.reduce((total, o) => total + quantityOf(o.lines, sku), 0), orders: orders.map((o) => o.number) };
}

/** Each product on an order, with what it needs, what is in stock and what other open orders were promised. */
const stockNeeds = (data: ErpData, lines: Line[], exceptOrder?: string) =>
  [...new Set(lines.map((l) => l.sku))].map((sku) => ({
    sku, name: productName(data, sku), need: quantityOf(lines, sku), have: stockOf(data, sku), promised: promisedOf(data, sku, exceptOrder),
  }));

/** Products an order needs more of than there is in stock. These stop it from shipping. */
export const shortages = (data: ErpData, lines: Line[]) =>
  stockNeeds(data, lines).filter((item) => item.need > item.have);

/**
 * Products that run short once every open order is counted, not just this one.
 * Only a warning: the order can still be saved, and shipped if the stock is there.
 */
export const overPromised = (data: ErpData, lines: Line[], order?: string) =>
  stockNeeds(data, lines, order).filter((item) => item.need + item.promised.quantity > item.have);

const MONTHS_SHOWN = 6;
/** What customers were invoiced in each of the last months, oldest first. */
export function monthlySales(data: ErpData) {
  return Array.from({ length: MONTHS_SHOWN }, (_, i) => {
    const month = monthsBefore(data.today.slice(0, 7), MONTHS_SHOWN - 1 - i);
    return { month, sales: sum(data.invoices.filter((n) => n.kind === "customer" && n.issued.startsWith(month)).map((n) => n.total)) };
  });
}

export const nextStatus: Partial<Record<SalesStatus, SalesStatus>> = {
  New: "Packing",
  Packing: "Ready to ship",
  "Ready to ship": "Shipped",
};

/** Works out every dashboard number from the records, so they always agree. */
export function summarize(data: ErpData) {
  const { today, products, salesOrders, purchaseOrders, invoices } = data;
  const months = monthlySales(data);
  const [lastMonth, thisMonth] = months.slice(-2);
  const unpaid = invoices
    .filter((i) => balanceOf(i) > 0)
    .sort((a, b) => a.due.localeCompare(b.due));
  const fromCustomers = unpaid.filter((i) => i.kind === "customer");
  const toSuppliers = unpaid.filter((i) => i.kind === "supplier");
  const openOrders = salesOrders.filter(isOpen).sort((a, b) => a.shipBy.localeCompare(b.shipBy));
  const owed = (items: Invoice[]) => sum(items.map(balanceOf));

  const lowStock = products
    .filter((p) => isLow(data, p))
    .map((product) => {
      const incoming = purchaseOrders
        .filter((o) => o.status === "Ordered")
        .sort((a, b) => a.expected.localeCompare(b.expected))
        .flatMap((o) => o.lines.filter((l) => l.sku === product.sku).map((l) => ({ quantity: l.quantity, arrives: o.expected })))[0];
      return { product, stock: stockOf(data, product.sku), incoming };
    })
    .sort((a, b) => a.stock / (a.product.reorderAt || 1) - b.stock / (b.product.reorderAt || 1));

  return {
    months,
    thisMonth,
    lastMonth,
    /** Null when there is nothing to compare with. */
    salesChangePercent: lastMonth.sales > 0 ? ((thisMonth.sales - lastMonth.sales) / lastMonth.sales) * 100 : null,
    lowStock,
    outOfStockCount: lowStock.filter((item) => item.stock <= 0).length,
    openOrders,
    openOrdersTotal: sum(openOrders.map((o) => orderTotal(o.lines))),
    lateOrdersCount: openOrders.filter((o) => daysUntil(o.shipBy, today) < 0).length,
    fromCustomers,
    toSuppliers,
    customersOwe: owed(fromCustomers),
    customersOverdue: owed(fromCustomers.filter((i) => isLate(i, today))),
    oweSuppliers: owed(toSuppliers),
    suppliersOverdue: owed(toSuppliers.filter((i) => isLate(i, today))),
    suppliersDueSoon: owed(toSuppliers.filter((i) => isDueSoon(i, today))),
  };
}

// ---------- Changing ----------

const clock = () => new Date().toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });

function log(data: ErpData, entry: Pick<Activity, "area" | "action" | "record" | "detail" | "products">): ErpData {
  const id = `a${data.activity.length + 1}`;
  return { ...data, activity: [{ id, date: data.today, time: clock(), person: CURRENT_PERSON, ...entry }, ...data.activity] };
}

/** Describes what happened to one product, for the products download. */
export function productChange(
  data: Pick<ErpData, "products">, sku: string, what: ProductChange["what"], more?: Omit<Partial<ProductChange>, "sku" | "what">,
): ProductChange {
  const product = data.products.find((p) => p.sku === sku);
  return { sku, name: product?.name ?? sku, category: product?.category ?? "", unit: product?.unit ?? "", what, ...more };
}

/** The products on an order that was shipped or received. */
export const orderChanges = (data: Pick<ErpData, "products">, what: "Sold" | "Received", order: { number: string; lines: Line[] }) =>
  order.lines.map((l) => productChange(data, l.sku, what, { quantity: what === "Sold" ? -l.quantity : l.quantity, note: order.number }));

function stockLevel(data: ErpData, sku: string): "ok" | "low" | "out" {
  const product = data.products.find((p) => p.sku === sku);
  if (!product || !isLow(data, product)) return "ok";
  return stockOf(data, sku) <= 0 ? "out" : "low";
}

/**
 * Runs after every change. A product alerts once when it becomes low, and once
 * more when it runs out. The alert goes away when the product is restocked.
 */
export function updateAlerts(before: ErpData, after: ErpData): ErpData {
  if (before.movements === after.movements && before.products === after.products) return after;
  const severity = { ok: 0, low: 1, out: 2 };
  let alerts = after.alerts;

  for (const { sku } of after.products) {
    // A new product always starts at 0, so that is not news.
    if (!before.products.some((p) => p.sku === sku)) continue;
    const was = stockLevel(before, sku);
    const now = stockLevel(after, sku);
    if (was === now) continue;
    if (now === "ok") {
      alerts = alerts.filter((a) => a.sku !== sku);
    } else if (severity[now] > severity[was]) {
      alerts = [{ sku, level: now, date: after.today, time: clock(), read: false }, ...alerts.filter((a) => a.sku !== sku)];
    } else {
      // Some stock came in, but not enough. That needs no new alert.
      alerts = alerts.map((a) => (a.sku === sku ? { ...a, level: now } : a));
    }
  }
  return alerts === after.alerts ? after : { ...after, alerts };
}

/** Marks one product's alert as read, or all of them. */
export const markAlertsRead = (data: ErpData, sku?: string): ErpData => ({
  ...data,
  alerts: data.alerts.map((a) => (sku === undefined || a.sku === sku ? { ...a, read: true } : a)),
});

function nextNumber(prefix: string, used: string[]) {
  const numbers = used.filter((n) => n.startsWith(prefix)).map((n) => Number(n.slice(prefix.length)));
  return prefix + String(Math.max(0, ...numbers) + 1).padStart(4, "0");
}

function addMovements(data: ErpData, type: Movement["type"], note: string, changes: { sku: string; change: number }[]): ErpData {
  const added = changes.map(({ sku, change }, i) => ({
    id: `m${data.movements.length + i}`, sku, type, change, note, person: CURRENT_PERSON, date: data.today,
  }));
  return { ...data, movements: [...data.movements, ...added] };
}

function addInvoice(data: ErpData, kind: Invoice["kind"], party: string, order: string, total: number) {
  const number = nextNumber(kind === "customer" ? "INV-" : "BILL-", data.invoices.map((i) => i.number));
  const due = addDays(data.today, kind === "customer" ? CUSTOMER_TERMS_DAYS : SUPPLIER_TERMS_DAYS);
  const invoice: Invoice = { number, kind, party, order, issued: data.today, due, total, payments: [] };
  return { number, data: { ...data, invoices: [invoice, ...data.invoices] } };
}

function checkLines(lines: Line[]) {
  if (lines.length === 0) throw new Error("Add at least one product.");
  for (const l of lines) {
    if (!Number.isInteger(l.quantity) || l.quantity <= 0) throw new Error("Each quantity must be a whole number above 0.");
    const problem = priceProblem("Each price", l.price);
    if (problem) throw new Error(problem);
  }
}

type Problems<T> = Partial<Record<keyof T, string>>;

function throwFirst(problems: Problems<object>) {
  const [first] = Object.values<string | undefined>(problems);
  if (first) throw new Error(first);
}

const PRICE_RULE = "Use numbers only, with at most 2 decimals, such as 12.50.";

/** A price of zero is never right, for a product or on an order, so it can't be saved. */
function priceProblem(label: string, value: number) {
  if (value === 0) return `${label} must be more than $0.00.`;
  return isMoney(value) ? undefined : PRICE_RULE;
}

function priceProblems({ price, cost }: Prices): Problems<Prices> {
  const problems: Problems<Prices> = {};
  const priceError = priceProblem("Selling price", price);
  const costError = priceProblem("Cost price", cost);
  if (priceError) problems.price = priceError;
  if (costError) problems.cost = costError;
  return problems;
}

/** What must be fixed before a product can be saved, for each box in the form. */
export function checkProduct(data: ErpData, product: Product, originalSku?: string): Problems<Product> {
  const problems: Problems<Product> = priceProblems(product);
  const sameSku = originalSku === undefined && data.products.find((p) => p.sku.toLowerCase() === product.sku.toLowerCase());
  if (!product.name) problems.name = "Enter a product name.";
  if (!product.sku) problems.sku = "Enter a SKU, such as MUG-07.";
  else if (sameSku) problems.sku = `${sameSku.sku} is already used by ${sameSku.name}${sameSku.active ? "" : " (archived)"}.`;
  if (!product.unit) problems.unit = "Enter a unit, such as each or box.";
  if (!Number.isInteger(product.reorderAt) || product.reorderAt < 0) problems.reorderAt = "Use a whole number, 0 or more.";
  return problems;
}

/** Things that are allowed, but may be a mistake. */
export function doubtsAboutProduct(data: ErpData, product: Product, originalSku?: string): string[] {
  const old = data.products.find((p) => p.sku === originalSku);
  const same = data.products.find((p) => p !== old && p.name.toLowerCase() === product.name.toLowerCase());
  const doubts: string[] = [];
  if (same && old?.name !== product.name) doubts.push(`You already have a product called ${same.name}${same.active ? "" : " (archived)"}.`);
  return doubts;
}

export function saveProduct(data: ErpData, product: Product, originalSku?: string): ErpData {
  throwFirst(checkProduct(data, product, originalSku));
  const old = data.products.find((p) => p.sku === originalSku);
  if (!old) {
    const added = { ...data, products: [...data.products, product] };
    return log(added, {
      products: [productChange(added, product.sku, "Added", { newPrice: product.price, newCost: product.cost })],
      area: "Products", action: "added", record: product.name, detail: `Price: ${formatMoney(product.price)}`,
    });
  }

  // The SKU links a product to its history, so it stays as it was.
  // Prices only change through changePrices, which asks for a reason.
  const updated = { ...product, sku: old.sku, active: old.active, price: old.price, cost: old.cost };
  const show = (value: string | number | boolean) => (typeof value === "number" ? formatCount(value) : String(value));
  const labels: [keyof Product, string][] = [
    ["name", "Name"], ["category", "Category"], ["unit", "Unit"], ["reorderAt", "Reorder at"],
  ];
  const changes = labels
    .filter(([key]) => old[key] !== updated[key])
    .map(([key, label]) => `${label}: ${show(old[key])} → ${show(updated[key])}`);
  if (changes.length === 0) return data;
  return log({ ...data, products: data.products.map((p) => (p === old ? updated : p)) }, {
    area: "Products", action: "updated", record: updated.name, detail: changes.join(", "),
    products: [productChange({ products: [updated] }, updated.sku, "Details changed", { note: changes.join(", ") })],
  });
}

export type Prices = Pick<Product, "price" | "cost">;

export function checkPrices(old: Prices, next: Prices, reason: string): Problems<Prices & { reason: 1 }> {
  const problems: Problems<Prices & { reason: 1 }> = priceProblems(next);
  if (next.price === old.price && next.cost === old.cost) problems.price = "Change at least one price.";
  if (!reason) problems.reason = "Enter a reason, such as supplier raised the cost.";
  return problems;
}

/** Such as "Selling price: $72.00 → $75.00". Only lists what changed. */
export const describePrices = (old: Prices, next: Prices) =>
  ([["price", "Selling price"], ["cost", "Cost price"]] as const)
    .filter(([key]) => old[key] !== next[key])
    .map(([key, label]) => `${label}: ${formatMoney(old[key])} → ${formatMoney(next[key])}`)
    .join(", ");

/** Existing orders and invoices keep the price they were made with. */
export function changePrices(data: ErpData, sku: string, next: Prices, reason: string): ErpData {
  const old = data.products.find((p) => p.sku === sku);
  if (!old) throw new Error("Product not found.");
  throwFirst(checkPrices(old, next, reason));
  const products = data.products.map((p) => (p === old ? { ...p, price: next.price, cost: next.cost } : p));
  return log({ ...data, products }, {
    area: "Products", action: "changed the price of", record: old.name, detail: `${describePrices(old, next)} (${reason})`,
    products: [productChange(data, sku, "Price changed", {
      ...(old.price !== next.price && { oldPrice: old.price, newPrice: next.price }),
      ...(old.cost !== next.cost && { oldCost: old.cost, newCost: next.cost }),
      note: reason,
    })],
  });
}

/** The open orders a product is on. Archiving waits until they are finished. */
export const openOrdersWith = (data: ErpData, sku: string) =>
  [...data.salesOrders.filter(isOpen), ...data.purchaseOrders.filter((o) => o.status === "Ordered")]
    .filter((o) => o.lines.some((l) => l.sku === sku))
    .map((o) => o.number);

/** Archiving hides a product from the list and from new orders. Its history stays. */
export function setArchived(data: ErpData, sku: string, archived: boolean): ErpData {
  const product = data.products.find((p) => p.sku === sku);
  if (!product || product.active !== archived) return data;
  const orders = openOrdersWith(data, sku);
  if (archived && orders.length > 0) throw new Error(`${product.name} is on an open order: ${orders.join(", ")}.`);
  const products = data.products.map((p) => (p === product ? { ...p, active: !archived } : p));
  return log({ ...data, products }, {
    area: "Products", action: archived ? "archived" : "restored", record: product.name, detail: `In stock: ${formatCount(stockOf(data, sku))}`,
    products: [productChange(data, sku, archived ? "Archived" : "Restored")],
  });
}

/** Leaves the data alone, but remembers which file was exported and what is in it. */
export const recordExport = (data: ErpData, file: string, contents: string): ErpData =>
  log(data, { area: "Exports", action: "exported", record: file, detail: contents });

/** Whether any order or stock history mentions the product. */
export const isUsed = (data: ErpData, sku: string) =>
  data.movements.some((m) => m.sku === sku) ||
  [...data.salesOrders, ...data.purchaseOrders].some((o) => o.lines.some((l) => l.sku === sku));

export function deleteProduct(data: ErpData, sku: string): ErpData {
  const product = data.products.find((p) => p.sku === sku);
  if (!product) return data;
  if (isUsed(data, sku)) throw new Error(`${product.name} has history, so it can only be archived.`);
  return log({
    ...data,
    products: data.products.filter((p) => p !== product),
    alerts: data.alerts.filter((a) => a.sku !== sku),
  }, { area: "Products", action: "deleted", record: product.name, detail: `SKU: ${sku}, never used`, products: [productChange(data, sku, "Deleted")] });
}

export function checkCorrection(data: ErpData, sku: string, change: number, reason: string): Problems<{ quantity: 1; reason: 1 }> {
  const stock = stockOf(data, sku);
  const problems: Problems<{ quantity: 1; reason: 1 }> = {};
  if (!Number.isInteger(change) || change === 0) problems.quantity = "Enter a whole number above 0.";
  else if (stock + change < 0) problems.quantity = `Only ${formatCount(stock)} in stock, so you can't remove ${formatCount(-change)}.`;
  if (!reason) problems.reason = "Enter a reason, such as damaged or recounted.";
  return problems;
}

/** Adding over 10 times what is normal for a product is often a typing mistake. */
export function isLargeCorrection(data: ErpData, sku: string, change: number) {
  const reorderAt = data.products.find((p) => p.sku === sku)?.reorderAt ?? 0;
  return change > 10 * Math.max(stockOf(data, sku), reorderAt, 10);
}

export function adjustStock(data: ErpData, sku: string, change: number, reason: string): ErpData {
  throwFirst(checkCorrection(data, sku, change, reason));
  const before = stockOf(data, sku);
  return log(addMovements(data, "Adjusted", reason, [{ sku, change }]), {
    area: "Products", action: "corrected stock of", record: productName(data, sku), detail: `In stock: ${formatCount(before)} → ${formatCount(before + change)} (${reason})`,
    products: [productChange(data, sku, "Stock corrected", { quantity: change, note: reason })],
  });
}

export function createSalesOrder(data: ErpData, input: Pick<SalesOrder, "customer" | "shipBy" | "lines">): ErpData {
  if (!input.customer) throw new Error("Enter a customer.");
  if (!input.shipBy) throw new Error("Choose a ship by date.");
  checkLines(input.lines);
  const number = nextNumber("SO-", data.salesOrders.map((o) => o.number));
  const order: SalesOrder = { number, ordered: data.today, status: "New", ...input };
  return log({ ...data, salesOrders: [order, ...data.salesOrders] }, {
    area: "Sales", action: "created", record: `${number}, ${input.customer}`, detail: `Order total: ${formatMoney(orderTotal(input.lines))}`,
  });
}

function setSalesStatus(data: ErpData, number: string, status: SalesStatus): ErpData {
  return { ...data, salesOrders: data.salesOrders.map((o) => (o.number === number ? { ...o, status } : o)) };
}

/** Moves an order one step forward. Shipping removes stock and creates the invoice. */
export function advanceSalesOrder(data: ErpData, number: string): ErpData {
  const order = data.salesOrders.find((o) => o.number === number);
  const status = order && nextStatus[order.status];
  if (!order || !status) throw new Error("This order can't be moved forward.");
  const record = `${number}, ${order.customer}`;
  const moved = setSalesStatus(data, number, status);
  if (status !== "Shipped") {
    return log(moved, { area: "Sales", action: "updated", record, detail: `Status: ${order.status} → ${status}` });
  }

  const short = shortages(data, order.lines);
  if (short.length > 0) throw new Error(`Not enough stock: ${short.map((s) => s.name).join(", ")}.`);
  const total = orderTotal(order.lines);
  const stocked = addMovements(moved, "Sold", number, order.lines.map((l) => ({ sku: l.sku, change: -l.quantity })));
  const invoiced = addInvoice(stocked, "customer", order.customer, number, total);
  return log(invoiced.data, {
    area: "Sales", action: "shipped", record, detail: `Invoice ${invoiced.number} created for ${formatMoney(total)}`,
    products: orderChanges(data, "Sold", order),
  });
}

export function cancelSalesOrder(data: ErpData, number: string): ErpData {
  const order = data.salesOrders.find((o) => o.number === number);
  if (!order || !isOpen(order)) throw new Error("This order can't be cancelled.");
  return log(setSalesStatus(data, number, "Cancelled"), {
    area: "Sales", action: "cancelled", record: `${number}, ${order.customer}`, detail: `Status: ${order.status} → Cancelled`,
  });
}

export function createPurchaseOrder(data: ErpData, input: Pick<PurchaseOrder, "supplier" | "expected" | "lines">): ErpData {
  if (!input.supplier) throw new Error("Enter a supplier.");
  if (!input.expected) throw new Error("Choose an expected date.");
  checkLines(input.lines);
  const number = nextNumber("PO-", data.purchaseOrders.map((o) => o.number));
  const order: PurchaseOrder = { number, ordered: data.today, status: "Ordered", ...input };
  return log({ ...data, purchaseOrders: [order, ...data.purchaseOrders] }, {
    area: "Buying", action: "created", record: `${number}, ${input.supplier}`, detail: `Order total: ${formatMoney(orderTotal(input.lines))}`,
  });
}

function openPurchase(data: ErpData, number: string) {
  const order = data.purchaseOrders.find((o) => o.number === number);
  if (!order || order.status !== "Ordered") throw new Error("This order is already closed.");
  return order;
}

const setPurchaseStatus = (data: ErpData, number: string, status: PurchaseOrder["status"]): ErpData => ({
  ...data,
  purchaseOrders: data.purchaseOrders.map((o) => (o.number === number ? { ...o, status } : o)),
});

/** Receiving adds stock and creates the bill to pay. */
export function receivePurchaseOrder(data: ErpData, number: string): ErpData {
  const order = openPurchase(data, number);
  const total = orderTotal(order.lines);
  const stocked = addMovements(setPurchaseStatus(data, number, "Received"), "Received", number,
    order.lines.map((l) => ({ sku: l.sku, change: l.quantity })));
  const billed = addInvoice(stocked, "supplier", order.supplier, number, total);
  return log(billed.data, {
    area: "Buying", action: "received", record: `${number}, ${order.supplier}`, detail: `Bill ${billed.number} created for ${formatMoney(total)}`,
    products: orderChanges(data, "Received", order),
  });
}

export function cancelPurchaseOrder(data: ErpData, number: string): ErpData {
  const order = openPurchase(data, number);
  return log(setPurchaseStatus(data, number, "Cancelled"), {
    area: "Buying", action: "cancelled", record: `${number}, ${order.supplier}`, detail: "Status: Ordered → Cancelled",
  });
}

export function recordPayment(data: ErpData, number: string, amount: number, method: string): ErpData {
  const invoice = data.invoices.find((i) => i.number === number);
  if (!invoice) throw new Error("Invoice not found.");
  const balance = balanceOf(invoice);
  if (!isMoney(amount) || amount === 0) throw new Error("Enter an amount above 0, with at most 2 decimals.");
  if (amount > balance) throw new Error(`Only ${formatMoney(balance)} is left to pay.`);
  const payment = { date: data.today, amount, method };
  const invoices = data.invoices.map((i) => (i === invoice ? { ...i, payments: [...i.payments, payment] } : i));
  return log({ ...data, invoices }, {
    area: "Payments", action: invoice.kind === "customer" ? "recorded a payment from" : "recorded a payment to",
    record: `${invoice.party}, ${number}`,
    detail: `Paid ${formatMoney(payment.amount)}, ${formatMoney(sum([balance, -amount]))} left`,
  });
}
