// SAMPLE DATA ONLY. More made-up orders, so that every list has several
// pages. The invoices, bills, payments and stock history are worked out from the
// orders, so everything agrees.
import { orderTotal } from "@/lib/erp";
import { addDays } from "@/lib/format";
import type { ErpData, Invoice, Movement, PurchaseOrder, SalesOrder, SalesStatus } from "@/lib/types";

type Records = Omit<ErpData, "activity">;
type Items = Record<string, number>;

/** Not shipped yet. These have no invoice and take nothing out of stock. */
const OPEN: [number: string, customer: string, ordered: string, shipBy: string, status: SalesStatus, items: Items][] = [
  ["SO-1050", "Lakeside Hotel", "2026-12-27", "2027-01-08", "New", { "HOM-03": 24, "HOM-01": 10 }],
  ["SO-1049", "Bright Minds Tutoring", "2026-12-26", "2027-01-06", "Packing", { "NTB-12": 40, "OFF-02": 60 }],
  ["SO-1044", "Corner Bakery", "2026-12-14", "2027-01-07", "New", { "MUG-06": 24, "KIT-06": 12 }],
  ["SO-1043", "Riverside Gym", "2026-12-11", "2027-01-11", "New", { "BTL-05": 30 }],
  ["SO-1041", "Harbor Books", "2026-12-07", "2027-01-12", "Packing", { "OFF-08": 30, "NTB-13": 15 }],
  ["SO-1040", "Summit Architects", "2026-12-03", "2027-01-14", "New", { "SHF-01": 6, "OFF-05": 12 }],
  ["SO-1038", "Lakeside Hotel", "2026-11-28", "2027-01-18", "New", { "LMP-06": 12, "HOM-02": 10 }],
];

/** Finished orders. "paid" is null while the invoice or bill is still to be paid. */
type Finished = [number: string, party: string, ordered: string, finished: string, invoice: string, paid: string | null, items: Items];
type Cancelled = [number: string, party: string, ordered: string, due: string, items: Items];

const SHIPPED: Finished[] = [
  ["SO-1037", "Corner Bakery", "2026-11-26", "2026-12-28", "INV-2044", null, { "KIT-04": 10, "KIT-01": 8 }],
  ["SO-1035", "Summit Architects", "2026-11-23", "2026-12-26", "INV-2043", null, { "OFF-01": 12, "OFF-06": 6 }],
  ["SO-1034", "Bright Minds Tutoring", "2026-11-20", "2026-12-22", "INV-2041", null, { "NTB-12": 50 }],
  ["SO-1032", "Lakeside Hotel", "2026-11-18", "2026-12-18", "INV-2039", null, { "HOM-01": 20, "HOM-03": 16 }],
  ["SO-1031", "Oak & Pine Rentals", "2026-11-17", "2026-12-17", "INV-2038", null, { "TBL-01": 4, "SHF-01": 5 }],
  ["SO-1030", "Maple Street Cafe", "2026-11-16", "2026-12-16", "INV-2037", null, { "MUG-06": 36 }],
  ["SO-1029", "Northside School", "2026-11-13", "2026-11-19", "INV-2027", "2026-12-02", { "OFF-02": 80, "NTB-13": 20 }],
  ["SO-1027", "Greenleaf Studio", "2026-11-11", "2026-11-17", "INV-2026", "2026-11-27", { "LMP-05": 30, "HOM-02": 8 }],
  ["SO-1026", "Harbor Books", "2026-11-10", "2026-11-14", "INV-2025", "2026-11-25", { "OFF-08": 25 }],
  ["SO-1025", "Corner Bakery", "2026-11-09", "2026-11-13", "INV-2024", "2026-11-23", { "KIT-06": 18, "KIT-04": 12 }],
  ["SO-1024", "Riverside Gym", "2026-11-06", "2026-11-12", "INV-2023", "2026-11-24", { "BTL-05": 25 }],
  ["SO-1023", "Summit Architects", "2026-11-05", "2026-11-10", "INV-2022", "2026-11-20", { "ORG-10": 10, "OFF-05": 8 }],
  ["SO-1021", "Lakeside Hotel", "2026-11-03", "2026-11-09", "INV-2021", "2026-11-19", { "LMP-06": 15 }],
  ["SO-1020", "Bright Minds Tutoring", "2026-11-02", "2026-11-06", "INV-2020", "2026-11-16", { "ORG-11": 12, "ORG-12": 12 }],
  ["SO-1019", "Greenleaf Studio", "2026-10-29", "2026-11-04", "INV-2019", "2026-11-16", { "OFF-04": 12, "CHR-02": 8 }],
  ["SO-1018", "Northside School", "2026-10-28", "2026-11-03", "INV-2018", "2026-11-13", { "TBL-02": 16 }],
  ["SO-1017", "Harbor Books", "2026-10-27", "2026-11-02", "INV-2017", "2026-11-12", { "SHF-02": 14 }],
  ["SO-1016", "Summit Architects", "2026-10-20", "2026-10-26", "INV-2016", "2026-11-06", { "LMP-03": 16, "SHF-01": 30 }],
  ["SO-1015", "Lakeside Hotel", "2026-10-12", "2026-10-16", "INV-2015", "2026-10-29", { "CHR-02": 30 }],
  ["SO-1014", "Corner Bakery", "2026-10-05", "2026-10-09", "INV-2014", "2026-10-21", { "KIT-03": 20, "KIT-05": 24 }],
  ["SO-1013", "Oak & Pine Rentals", "2026-09-14", "2026-09-18", "INV-2013", "2026-09-30", { "CHR-01": 45 }],
  ["SO-1012", "Northside School", "2026-09-01", "2026-09-04", "INV-2012", "2026-09-17", { "BAG-05": 40, "NTB-11": 100 }],
  ["SO-1011", "Bright Minds Tutoring", "2026-08-17", "2026-08-21", "INV-2011", "2026-09-02", { "CHR-03": 14, "NTB-12": 60 }],
  ["SO-1010", "Lakeside Hotel", "2026-08-03", "2026-08-07", "INV-2010", "2026-08-20", { "HOM-04": 40, "LMP-03": 12 }],
  ["SO-1009", "Northside School", "2026-07-15", "2026-07-21", "INV-2009", "2026-08-03", { "TBL-02": 20, "OFF-04": 10 }],
  ["SO-1008", "Summit Architects", "2026-07-06", "2026-07-10", "INV-2008", "2026-07-22", { "CHR-03": 12, "SHF-02": 5 }],
];

const CANCELLED: Cancelled[] = [
  ["SO-1033", "Oak & Pine Rentals", "2026-11-19", "2026-11-27", { "TBL-02": 6 }],
  ["SO-1028", "Greenleaf Studio", "2026-11-12", "2026-11-20", { "LMP-04": 10 }],
  ["SO-1022", "Maple Street Cafe", "2026-11-04", "2026-11-12", { "KIT-05": 6 }],
];

const RECEIVED: Finished[] = [
  ["PO-0309", "Flow Bottles Co.", "2026-12-17", "2026-12-28", "BILL-0721", null, { "BTL-05": 20 }],
  ["PO-0308", "Hearth Home Goods", "2026-12-12", "2026-12-22", "BILL-0720", null, { "HOM-01": 20, "HOM-02": 15 }],
  ["PO-0307", "Paper & Co. Supply", "2026-12-08", "2026-12-17", "BILL-0719", null, { "OFF-02": 100, "OFF-08": 40 }],
  ["PO-0305", "Timberline Furniture", "2026-12-02", "2026-12-11", "BILL-0717", null, { "SHF-01": 10 }],
  ["PO-0303", "Clayworks Trading", "2026-11-29", "2026-12-09", "BILL-0716", null, { "MUG-06": 30 }],
  ["PO-0302", "Brightline Lighting", "2026-11-28", "2026-12-05", "BILL-0714", null, { "LMP-05": 60 }],
  ["PO-0300", "Paper & Co. Supply", "2026-11-25", "2026-12-04", "BILL-0713", null, { "NTB-12": 40 }],
  ["PO-0299", "Cotton Road Textiles", "2026-11-23", "2026-12-02", "BILL-0711", null, { "KIT-01": 30 }],
  ["PO-0297", "Timberline Furniture", "2026-11-19", "2026-12-01", "BILL-0710", null, { "TBL-01": 4 }],
  ["PO-0296", "Hearth Home Goods", "2026-11-18", "2026-11-27", "BILL-0708", "2026-12-18", { "HOM-03": 30 }],
  ["PO-0295", "Flow Bottles Co.", "2026-11-17", "2026-11-26", "BILL-0707", "2026-12-17", { "BTL-05": 20 }],
  ["PO-0294", "Paper & Co. Supply", "2026-11-16", "2026-11-25", "BILL-0706", "2026-12-16", { "OFF-01": 20, "OFF-06": 20 }],
  ["PO-0293", "Clayworks Trading", "2026-11-13", "2026-11-23", "BILL-0705", "2026-12-11", { "KIT-06": 20 }],
  ["PO-0291", "Brightline Lighting", "2026-11-11", "2026-11-20", "BILL-0704", "2026-12-09", { "LMP-06": 20 }],
  ["PO-0290", "Paper & Co. Supply", "2026-11-10", "2026-11-18", "BILL-0703", "2026-12-08", { "OFF-05": 25 }],
  ["PO-0289", "Clayworks Trading", "2026-11-09", "2026-11-17", "BILL-0702", "2026-12-07", { "KIT-04": 25 }],
  ["PO-0288", "Cotton Road Textiles", "2026-11-06", "2026-11-16", "BILL-0701", "2026-12-04", { "BAG-07": 12 }],
  ["PO-0287", "Paper & Co. Supply", "2026-11-05", "2026-11-13", "BILL-0700", "2026-12-03", { "NTB-13": 20 }],
  ["PO-0286", "Hearth Home Goods", "2026-11-04", "2026-11-12", "BILL-0699", "2026-12-02", { "HOM-02": 20 }],
  ["PO-0285", "Paper & Co. Supply", "2026-11-03", "2026-11-11", "BILL-0698", "2026-12-01", { "ORG-11": 20, "ORG-12": 20 }],
];

const CANCELLED_BUYING: Cancelled[] = [
  ["PO-0310", "Clayworks Trading", "2026-12-22", "2027-01-04", { "KIT-06": 30 }],
  ["PO-0292", "Timberline Furniture", "2026-11-12", "2026-11-24", { "CHR-03": 4 }],
];

export function addSampleOrders(data: Records): Records {
  const toLines = (items: Items, price: "price" | "cost") => Object.entries(items).map(([sku, quantity]) => {
    const product = data.products.find((p) => p.sku === sku);
    if (!product) throw new Error(`Sample order has an unknown product: ${sku}`);
    return { sku, quantity, price: product[price] };
  });

  const sales: SalesOrder[] = [
    ...OPEN.map(([number, customer, ordered, shipBy, status, items]) => ({ number, customer, ordered, shipBy, status, lines: toLines(items, "price") })),
    ...SHIPPED.map(([number, customer, ordered, shipped, , , items]) => (
      { number, customer, ordered, shipBy: addDays(shipped, 1), status: "Shipped" as const, lines: toLines(items, "price") }
    )),
    ...CANCELLED.map(([number, customer, ordered, shipBy, items]) => ({ number, customer, ordered, shipBy, status: "Cancelled" as const, lines: toLines(items, "price") })),
  ];
  const purchases: PurchaseOrder[] = [
    ...RECEIVED.map(([number, supplier, ordered, expected, , , items]) => ({ number, supplier, ordered, expected, status: "Received" as const, lines: toLines(items, "cost") })),
    ...CANCELLED_BUYING.map(([number, supplier, ordered, expected, items]) => ({ number, supplier, ordered, expected, status: "Cancelled" as const, lines: toLines(items, "cost") })),
  ];

  const toInvoice = (kind: Invoice["kind"]) => ([order, party, , issued, number, paid, items]: Finished): Invoice => {
    const total = orderTotal(toLines(items, kind === "customer" ? "price" : "cost"));
    const payments = paid ? [{ date: paid, amount: total, method: "Bank transfer" }] : [];
    return { number, kind, party, order, issued, due: addDays(issued, kind === "customer" ? 14 : 30), total, payments };
  };

  const toMovements = (type: "Sold" | "Received") => ([note, , , date, , , items]: Finished) =>
    Object.entries(items).map(([sku, quantity]): Movement => ({
      id: `${note}-${sku}`, sku, type, change: type === "Sold" ? -quantity : quantity, note,
      person: type === "Sold" ? "Marco Silva" : "Ana Reyes", date,
    }));
  const moved = [...SHIPPED.flatMap(toMovements("Sold")), ...RECEIVED.flatMap(toMovements("Received"))];
  // The opening count makes up for these orders, so today's stock stays the same.
  const counted = data.movements.map((m) => (m.note === "Opening count"
    ? { ...m, change: moved.reduce((total, other) => (other.sku === m.sku ? total - other.change : total), m.change) }
    : m));

  const newestFirst = <T extends { number: string }>(items: T[]) => items.sort((a, b) => b.number.localeCompare(a.number));
  const ofKind = (kind: Invoice["kind"]) => data.invoices.filter((i) => i.kind === kind);
  return {
    ...data,
    salesOrders: newestFirst([...data.salesOrders, ...sales]),
    purchaseOrders: newestFirst([...data.purchaseOrders, ...purchases]),
    invoices: [
      ...newestFirst([...ofKind("customer"), ...SHIPPED.map(toInvoice("customer"))]),
      ...newestFirst([...ofKind("supplier"), ...RECEIVED.map(toInvoice("supplier"))]),
    ],
    movements: [...counted, ...moved].sort((a, b) => a.date.localeCompare(b.date)),
  };
}
