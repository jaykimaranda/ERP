// Every change a person can make, as a request to the backend. The rules are
// checked there, and the answer is the newest data. See change() in store.tsx.
import type { Prices } from "@/lib/erp";
import type { Invoice, Line, Product, PurchaseOrder, SalesOrder } from "@/lib/types";

export type Change = { path: string; method: "POST" | "PUT" | "DELETE"; body?: unknown };

const send = (method: Change["method"], path: string, body?: unknown): Change => ({ method, path: `/api/${path}`, body });

export const addProduct = ({ sku, name, category, unit, reorderAt, price, cost }: Omit<Product, "id" | "active">) =>
  send("POST", "products", { sku, name, category, unit, reorderAt, price, cost });

const DETAILS = ["name", "category", "unit", "reorderAt"] as const;
/** Sends only what this person changed, so it doesn't undo what someone else changed in the meantime. */
export const editProduct = (before: Product, after: Omit<Product, "id">) =>
  send("PUT", `products/${before.id}`, Object.fromEntries(DETAILS.filter((key) => before[key] !== after[key]).map((key) => [key, after[key]])));

/** `seen` are the prices the person was looking at. The backend stops the change if they are no longer right. */
export const changePrices = (id: number, seen: Prices, next: Prices, reason: string) =>
  send("PUT", `products/${id}/prices`, { price: next.price, cost: next.cost, oldPrice: seen.price, oldCost: seen.cost, reason });

export const adjustStock = (id: number, change: number, reason: string) => send("POST", `products/${id}/stock`, { change, reason });
export const setArchived = (id: number, archived: boolean) => send("PUT", `products/${id}/archived`, { archived });
export const deleteProduct = (id: number) => send("DELETE", `products/${id}`);

export const createSalesOrder = (order: { customer: string; shipBy: string; lines: Line[] }) => send("POST", "sales-orders", order);
export const createPurchaseOrder = (order: { supplier: string; expected: string; lines: Line[] }) => send("POST", "purchase-orders", order);

/** Sends the status on the screen too, so that two clicks never move an order two steps. */
export const moveSalesOrder = ({ number, status }: SalesOrder, to: SalesOrder["status"]) =>
  send("PUT", `sales-orders/${encodeURIComponent(number)}/status`, { seen: status, to });
export const movePurchaseOrder = ({ number, status }: PurchaseOrder, to: PurchaseOrder["status"]) =>
  send("PUT", `purchase-orders/${encodeURIComponent(number)}/status`, { seen: status, to });

export const recordPayment = ({ number }: Invoice, amount: number, method: string) =>
  send("POST", `invoices/${encodeURIComponent(number)}/payments`, { amount, method });

/** One product's alert, or all of them. */
export const markAlertsRead = (sku?: string) => send("POST", "alerts/read", { sku });

/** The backend gives a products file its name, from the count that everyone shares. */
export const recordExport = (kind: "products" | "all", contents: string, name?: string) => send("POST", "exports", { kind, contents, name });
