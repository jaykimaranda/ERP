import { toCsv, type Columns } from "@/lib/csv";
import { inDays, type Days } from "@/lib/format";
import { balanceOf, invoiceStatus, orderTotal, productName, stockOf } from "@/lib/erp";
import type { ErpData, Invoice, Line } from "@/lib/types";

export type DataFile = { name: string; label: string; count: number; csv: string; /** A list of how things are now, whatever the dates. */ current?: boolean };

/** Such as ERP-Report-2026-12-30.zip, or with both days for a range. All dates uses today. */
export function reportName(days: Days | null, today: string) {
  const { start, end } = days ?? { start: today, end: today };
  return `ERP-Report-${start === end ? start : `${start}-to-${end}`}.zip`;
}

export const firstDayOfData = (data: ErpData) =>
  [...data.movements.map((m) => m.date), ...data.salesOrders.map((o) => o.ordered), ...data.purchaseOrders.map((o) => o.ordered)]
    .reduce((first, day) => (day < first ? day : first), data.today);

/**
 * Everything in the ERP, one CSV for each area. The files match up by SKU,
 * order number and invoice number. With dates, each area is filtered by its
 * own date: when it was ordered, issued, paid or moved.
 */
export function allData(data: ErpData, days: Days | null): DataFile[] {
  const inside = (day: string) => inDays(day, days);
  const file = <T>(name: string, label: string, columns: Columns<T>, rows: T[], count = rows.length): DataFile =>
    ({ name: `${name}.csv`, label, count, csv: toCsv(columns, rows) });
  const invoiceOf = (order: string) => data.invoices.find((i) => i.order === order)?.number;

  // Orders have one row for each product, with the order's own details repeated.
  const withLines = <T extends { lines: Line[] }>(orders: T[]) => orders.flatMap((order) => order.lines.map((line) => ({ order, line })));
  const lineColumns: Columns<{ line: Line }> = [
    ["SKU", ({ line }) => line.sku],
    ["Product", ({ line }) => productName(data, line.sku)],
    ["Quantity", ({ line }) => line.quantity],
    ["Price each", ({ line }) => line.price],
    ["Line total", ({ line }) => orderTotal([line])],
  ];

  const invoiceFile = (kind: Invoice["kind"], name: string, label: string, number: string, party: string, order: string) =>
    file<Invoice>(name, label, [
      [number, (i) => i.number],
      [party, (i) => i.party],
      [order, (i) => i.order],
      ["Issued", (i) => i.issued],
      ["Due", (i) => i.due],
      ["Status", (i) => invoiceStatus(i, data.today)],
      ["Total", (i) => i.total],
      ["Paid", (i) => balanceOf({ ...i, total: 0 }) * -1 || 0],
      ["Left to pay", (i) => balanceOf(i)],
    ], data.invoices.filter((i) => i.kind === kind && inside(i.issued)));

  const sales = data.salesOrders.filter((o) => inside(o.ordered));
  const purchases = data.purchaseOrders.filter((o) => inside(o.ordered));

  return [
    { current: true, ...file("products", "Products", [
      ["SKU", (p) => p.sku],
      ["Product", (p) => p.name],
      ["Category", (p) => p.category],
      ["Unit", (p) => p.unit],
      ["In stock", (p) => stockOf(data, p.sku)],
      ["Reorder at", (p) => p.reorderAt],
      ["Stock status", (p) => (stockOf(data, p.sku) <= 0 ? "Out of stock" : stockOf(data, p.sku) <= p.reorderAt ? "Low stock" : "In stock")],
      ["Selling price", (p) => p.price],
      ["Cost price", (p) => p.cost],
      ["Archived", (p) => (p.active ? "No" : "Yes")],
    ], data.products) },
    file("stock-history", "Stock history", [
      ["Date", (m) => m.date],
      ["SKU", (m) => m.sku],
      ["Product", (m) => productName(data, m.sku)],
      ["Type", (m) => m.type],
      ["Quantity", (m) => m.change],
      ["Order or reason", (m) => m.note],
      ["Changed by", (m) => m.person],
    ], data.movements.filter((m) => inside(m.date)).reverse()),
    file("sales-orders", "Sales orders", [
      ["Sales order", ({ order }) => order.number],
      ["Customer", ({ order }) => order.customer],
      ["Ordered", ({ order }) => order.ordered],
      ["Ship by", ({ order }) => order.shipBy],
      ["Status", ({ order }) => order.status],
      ["Invoice", ({ order }) => invoiceOf(order.number)],
      ...lineColumns,
    ], withLines(sales), sales.length),
    file("purchase-orders", "Purchase orders", [
      ["Purchase order", ({ order }) => order.number],
      ["Supplier", ({ order }) => order.supplier],
      ["Ordered", ({ order }) => order.ordered],
      ["Expected", ({ order }) => order.expected],
      ["Status", ({ order }) => order.status],
      ["Bill", ({ order }) => invoiceOf(order.number)],
      ...lineColumns,
    ], withLines(purchases), purchases.length),
    invoiceFile("customer", "customer-invoices", "Customer invoices", "Invoice", "Customer", "Sales order"),
    invoiceFile("supplier", "supplier-bills", "Supplier bills", "Bill", "Supplier", "Purchase order"),
    file("payments", "Payments", [
      ["Date", ({ payment }) => payment.date],
      ["Direction", ({ invoice }) => (invoice.kind === "customer" ? "From customer" : "To supplier")],
      ["Name", ({ invoice }) => invoice.party],
      ["Invoice or bill", ({ invoice }) => invoice.number],
      ["Amount", ({ payment }) => payment.amount],
      ["Paid by", ({ payment }) => payment.method],
    ], data.invoices
      .flatMap((invoice) => invoice.payments.map((payment) => ({ invoice, payment })))
      .filter(({ payment }) => inside(payment.date))
      .sort((a, b) => b.payment.date.localeCompare(a.payment.date))),
  ];
}
