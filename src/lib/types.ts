export type Product = {
  id: number;
  sku: string;
  name: string;
  category: string;
  unit: string;
  cost: number;
  price: number;
  /** Reorder when stock falls to this number or below. */
  reorderAt: number;
  /** False means archived. Used products are never deleted, so their history stays. */
  active: boolean;
};

/** A product that needs restocking. Each product has one at most. */
export type StockAlert = {
  sku: string;
  level: "low" | "out";
  date: string;
  time?: string;
  read: boolean;
};

/** Stock is never typed over. It is the sum of a product's movements. */
export type Movement = {
  id: string;
  sku: string;
  type: "Received" | "Sold" | "Adjusted";
  /** Positive adds stock, negative removes it. */
  change: number;
  /** An order number, or the reason for an adjustment. */
  note: string;
  person: string;
  date: string;
};

export type Line = { sku: string; quantity: number; price: number };

export type SalesStatus = "New" | "Packing" | "Ready to ship" | "Shipped" | "Cancelled";
export type SalesOrder = {
  number: string;
  customer: string;
  ordered: string;
  shipBy: string;
  status: SalesStatus;
  lines: Line[];
};

export type PurchaseStatus = "Ordered" | "Received" | "Cancelled";
export type PurchaseOrder = {
  number: string;
  supplier: string;
  ordered: string;
  expected: string;
  status: PurchaseStatus;
  lines: Line[];
};

export type Payment = { date: string; amount: number; method: string };

/** "customer" invoices are owed to us. "supplier" bills are owed by us. */
export type Invoice = {
  number: string;
  kind: "customer" | "supplier";
  party: string;
  order: string;
  issued: string;
  due: string;
  total: number;
  payments: Payment[];
};

/** What happened to one product, kept with the log entry. Name, category and unit are as they were then. */
export type ProductChange = Pick<Product, "sku" | "name" | "category" | "unit"> & {
  what: "Added" | "Received" | "Sold" | "Stock corrected" | "Price changed" | "Details changed" | "Archived" | "Restored" | "Deleted";
  /** Positive adds stock, negative removes it. */
  quantity?: number;
  oldPrice?: number;
  newPrice?: number;
  oldCost?: number;
  newCost?: number;
  /** The reason, the order number, or what was edited. */
  note?: string;
};

/** One line in the activity log: who changed what, and when. */
export type Activity = {
  id: string;
  date: string;
  time: string;
  person: string;
  /** Which part of the app it happened in. */
  area: "Products" | "Sales" | "Buying" | "Payments" | "Exports" | "Users";
  action: string;
  record: string;
  detail: string;
  /** The products it changed, for the products download. */
  products?: ProductChange[];
};

export type ErpData = {
  today: string;
  /** Who asked for this. */
  account: { name: string; role: "admin" | "staff" };
  /** Whether the made-up records are still in the database. */
  samples: boolean;
  /** The number of the last products download. Everyone shares one count. */
  lastExport: number;
  products: Product[];
  movements: Movement[];
  salesOrders: SalesOrder[];
  purchaseOrders: PurchaseOrder[];
  invoices: Invoice[];
  /** Newest first. */
  alerts: StockAlert[];
  /** Newest first. Empty for staff, because only admins may see the log. */
  activity: Activity[];
};
