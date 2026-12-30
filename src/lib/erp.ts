// Works out every number on the screens from the records, and checks forms while
// someone types. The backend checks each change again before it saves it.
import { daysUntil, formatCount, formatMoney, monthsBefore } from "@/lib/format";
import type { ErpData, Invoice, Line, Product, SalesOrder, SalesStatus } from "@/lib/types";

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

// ---------- Checking a form ----------

type Problems<T> = Partial<Record<keyof T, string>>;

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
export function checkProduct(data: ErpData, product: Omit<Product, "id">, originalSku?: string): Problems<Product> {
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
export function doubtsAboutProduct(data: ErpData, product: Omit<Product, "id">, originalSku?: string): string[] {
  const old = data.products.find((p) => p.sku === originalSku);
  const same = data.products.find((p) => p !== old && p.name.toLowerCase() === product.name.toLowerCase());
  const doubts: string[] = [];
  if (same && old?.name !== product.name) doubts.push(`You already have a product called ${same.name}${same.active ? "" : " (archived)"}.`);
  return doubts;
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

/** The open orders a product is on. Archiving waits until they are finished. */
export const openOrdersWith = (data: ErpData, sku: string) =>
  [...data.salesOrders.filter(isOpen), ...data.purchaseOrders.filter((o) => o.status === "Ordered")]
    .filter((o) => o.lines.some((l) => l.sku === sku))
    .map((o) => o.number);

/** Whether any order or stock history mentions the product. */
export const isUsed = (data: ErpData, sku: string) =>
  data.movements.some((m) => m.sku === sku) ||
  [...data.salesOrders, ...data.purchaseOrders].some((o) => o.lines.some((l) => l.sku === sku));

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
