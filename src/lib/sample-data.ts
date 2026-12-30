// SAMPLE DATA ONLY. Every name and number here is made up.
// When a database is chosen, replace getErpData() and keep the same shape.
import { orderChanges, productChange } from "@/lib/erp";
import { pastActivity } from "@/lib/sample-log";
import { addSampleOrders } from "@/lib/sample-orders";
import type { Activity, ErpData, Line, Movement } from "@/lib/types";

const line = (sku: string, quantity: number, price: number): Line => ({ sku, quantity, price });

const move = (
  date: string,
  type: Movement["type"],
  note: string,
  person: string,
  changes: Record<string, number>,
): Movement[] =>
  Object.entries(changes).map(([sku, change]) => ({
    id: `${note}-${sku}-${date}`,
    sku,
    type,
    change,
    note,
    person,
    date,
  }));

const records: Omit<ErpData, "activity"> = addSampleOrders({
  // Fixed so that the sample always tells the same story.
  today: "2026-12-30",
  person: "",
  products: [
    { sku: "BAG-03", name: "Canvas tote bag", category: "Bags", unit: "each", cost: 8, price: 18, reorderAt: 20, active: true },
    { sku: "MUG-05", name: "Ceramic mug", category: "Kitchen", unit: "each", cost: 5, price: 12.75, reorderAt: 24, active: true },
    { sku: "LMP-02", name: "Desk lamp", category: "Lighting", unit: "each", cost: 22, price: 38, reorderAt: 10, active: true },
    { sku: "ORG-09", name: "Drawer organizer", category: "Office", unit: "each", cost: 11.4, price: 24, reorderAt: 20, active: true },
    { sku: "CHR-01", name: "Folding chair", category: "Furniture", unit: "each", cost: 27, price: 45, reorderAt: 12, active: true },
    { sku: "PEN-07", name: "Gel pens", category: "Office", unit: "pack", cost: 7, price: 14.25, reorderAt: 60, active: true },
    { sku: "NTB-11", name: "Notebook, A5", category: "Office", unit: "each", cost: 2.85, price: 6, reorderAt: 50, active: true },
    { sku: "BTL-04", name: "Water bottle", category: "Kitchen", unit: "each", cost: 9, price: 19.95, reorderAt: 30, active: true },
    { sku: "BAG-04", name: "Laptop sleeve", category: "Bags", unit: "each", cost: 12, price: 28, reorderAt: 15, active: true },
    { sku: "BAG-05", name: "Backpack", category: "Bags", unit: "each", cost: 24, price: 54.95, reorderAt: 10, active: true },
    { sku: "BAG-06", name: "Zip pouch", category: "Bags", unit: "each", cost: 3, price: 8, reorderAt: 25, active: true },
    { sku: "BAG-07", name: "Lunch bag", category: "Bags", unit: "each", cost: 7, price: 16, reorderAt: 15, active: true },
    { sku: "MUG-06", name: "Glass tumbler", category: "Kitchen", unit: "each", cost: 3, price: 8, reorderAt: 30, active: true },
    { sku: "KIT-01", name: "Tea towel", category: "Kitchen", unit: "each", cost: 2.5, price: 6.95, reorderAt: 30, active: true },
    { sku: "KIT-02", name: "Cutting board", category: "Kitchen", unit: "each", cost: 9, price: 21, reorderAt: 12, active: true },
    { sku: "KIT-03", name: "Coffee press", category: "Kitchen", unit: "each", cost: 14, price: 31.95, reorderAt: 10, active: true },
    { sku: "KIT-04", name: "Storage jar", category: "Kitchen", unit: "each", cost: 4, price: 10, reorderAt: 25, active: true },
    { sku: "KIT-05", name: "Serving tray", category: "Kitchen", unit: "each", cost: 10, price: 24, reorderAt: 10, active: true },
    { sku: "KIT-06", name: "Coaster set", category: "Kitchen", unit: "each", cost: 4, price: 11, reorderAt: 20, active: true },
    { sku: "LMP-03", name: "Floor lamp", category: "Lighting", unit: "each", cost: 38, price: 79, reorderAt: 6, active: true },
    { sku: "LMP-04", name: "Clip light", category: "Lighting", unit: "each", cost: 8, price: 18.75, reorderAt: 15, active: true },
    { sku: "LMP-05", name: "LED bulb", category: "Lighting", unit: "each", cost: 1.85, price: 5.95, reorderAt: 60, active: true },
    { sku: "LMP-06", name: "String lights", category: "Lighting", unit: "each", cost: 6, price: 15, reorderAt: 20, active: true },
    { sku: "ORG-10", name: "Letter tray", category: "Office", unit: "each", cost: 7, price: 16, reorderAt: 15, active: true },
    { sku: "ORG-11", name: "Pen holder", category: "Office", unit: "each", cost: 3, price: 9, reorderAt: 25, active: true },
    { sku: "ORG-12", name: "Magazine file", category: "Office", unit: "each", cost: 3.6, price: 9.75, reorderAt: 20, active: true },
    { sku: "ORG-13", name: "Cable box", category: "Office", unit: "each", cost: 8, price: 18, reorderAt: 12, active: true },
    { sku: "OFF-01", name: "Stapler", category: "Office", unit: "each", cost: 5, price: 12, reorderAt: 20, active: true },
    { sku: "OFF-02", name: "Sticky notes", category: "Office", unit: "each", cost: 1.5, price: 3.95, reorderAt: 80, active: true },
    { sku: "OFF-03", name: "Desk calendar", category: "Office", unit: "each", cost: 4, price: 11, reorderAt: 20, active: true },
    { sku: "OFF-04", name: "Whiteboard", category: "Office", unit: "each", cost: 18, price: 42, reorderAt: 8, active: true },
    { sku: "OFF-05", name: "Mouse pad", category: "Office", unit: "each", cost: 3, price: 9, reorderAt: 25, active: true },
    { sku: "OFF-06", name: "Scissors", category: "Office", unit: "each", cost: 3, price: 8, reorderAt: 25, active: true },
    { sku: "OFF-07", name: "Tape dispenser", category: "Office", unit: "each", cost: 4, price: 10, reorderAt: 20, active: true },
    { sku: "OFF-08", name: "Highlighters", category: "Office", unit: "each", cost: 3, price: 8, reorderAt: 40, active: true },
    { sku: "NTB-12", name: "Notebook, A4", category: "Office", unit: "each", cost: 4, price: 9, reorderAt: 40, active: true },
    { sku: "NTB-13", name: "Sketchbook", category: "Office", unit: "each", cost: 6, price: 14, reorderAt: 20, active: true },
    { sku: "CHR-02", name: "Bar stool", category: "Furniture", unit: "each", cost: 34, price: 72, reorderAt: 6, active: true },
    { sku: "CHR-03", name: "Office chair", category: "Furniture", unit: "each", cost: 68, price: 149, reorderAt: 4, active: true },
    { sku: "TBL-01", name: "Side table", category: "Furniture", unit: "each", cost: 30, price: 65, reorderAt: 6, active: true },
    { sku: "TBL-02", name: "Folding table", category: "Furniture", unit: "each", cost: 42, price: 88, reorderAt: 5, active: true },
    { sku: "SHF-01", name: "Wall shelf", category: "Furniture", unit: "each", cost: 13, price: 29, reorderAt: 12, active: true },
    { sku: "SHF-02", name: "Bookcase", category: "Furniture", unit: "each", cost: 55, price: 120, reorderAt: 4, active: true },
    { sku: "BTL-05", name: "Travel mug", category: "Kitchen", unit: "each", cost: 8, price: 19, reorderAt: 20, active: true },
    { sku: "HOM-01", name: "Picture frame", category: "Home", unit: "each", cost: 5, price: 13, reorderAt: 25, active: true },
    { sku: "HOM-02", name: "Plant pot", category: "Home", unit: "each", cost: 6, price: 15, reorderAt: 20, active: true },
    { sku: "HOM-03", name: "Scented candle", category: "Home", unit: "each", cost: 5.25, price: 13.5, reorderAt: 30, active: true },
    { sku: "HOM-04", name: "Throw blanket", category: "Home", unit: "each", cost: 15, price: 36, reorderAt: 10, active: true },
  ],
  // Oldest first.
  movements: [
    ...move("2026-07-01", "Adjusted", "Opening count", "Ana Reyes", {
      "BAG-03": 25, "MUG-05": 30, "LMP-02": 10, "ORG-09": 42, "CHR-01": 66, "PEN-07": 90, "NTB-11": 72, "BTL-04": 175,
      "BAG-04": 44, "BAG-05": 26, "BAG-06": 90, "BAG-07": 38, "MUG-06": 96, "KIT-01": 84, "KIT-02": 31, "KIT-03":
      22, "KIT-04": 73, "KIT-05": 27, "KIT-06": 58, "LMP-03": 14, "LMP-04": 41, "LMP-05": 210, "LMP-06": 52,
      "ORG-10": 47, "ORG-11": 68, "ORG-12": 55, "ORG-13": 33, "OFF-01": 61, "OFF-02": 260, "OFF-03": 48, "OFF-04":
      19, "OFF-05": 77, "OFF-06": 64, "OFF-07": 45, "OFF-08": 125, "NTB-12": 130, "NTB-13": 49, "CHR-02": 15,
      "CHR-03": 11, "TBL-01": 16, "TBL-02": 13, "SHF-01": 34, "SHF-02": 9, "BTL-05": 62, "HOM-01": 71, "HOM-02": 53,
      "HOM-03": 88, "HOM-04": 29,
    }),
    ...move("2026-11-28", "Sold", "SO-1036", "Marco Silva", { "BTL-04": -30 }),
    ...move("2026-11-30", "Received", "PO-0298", "Ana Reyes", { "BAG-03": 30 }),
    ...move("2026-12-03", "Received", "PO-0301", "Ana Reyes", { "LMP-02": 15 }),
    ...move("2026-12-04", "Sold", "SO-1039", "Marco Silva", { "BAG-03": -40, "NTB-11": -60 }),
    ...move("2026-12-06", "Received", "PO-0304", "Ana Reyes", { "PEN-07": 100, "ORG-09": 40 }),
    ...move("2026-12-13", "Received", "PO-0306", "Ana Reyes", { "MUG-05": 40 }),
    ...move("2026-12-13", "Sold", "SO-1042", "Marco Silva", { "BTL-04": -47 }),
    ...move("2026-12-20", "Sold", "SO-1045", "Marco Silva", { "CHR-01": -30, "PEN-07": -50, "ORG-09": -20 }),
    ...move("2026-12-25", "Sold", "SO-1046", "Marco Silva", { "MUG-05": -60, "BTL-04": -10 }),
    ...move("2026-12-30", "Sold", "SO-1047", "Marco Silva", { "LMP-02": -25, "ORG-09": -10 }),
    ...move("2026-12-30", "Adjusted", "Broken in storage", "Ana Reyes", { "MUG-05": -2 }),
  ],
  salesOrders: [
    { number: "SO-1054", customer: "Oak & Pine Rentals", ordered: "2026-12-30", shipBy: "2027-01-05", status: "New", lines: [line("CHR-01", 14, 45), line("BTL-04", 10, 19.95)] },
    { number: "SO-1053", customer: "Greenleaf Studio", ordered: "2026-12-29", shipBy: "2027-01-04", status: "New", lines: [line("LMP-02", 20, 38), line("ORG-09", 15, 24)] },
    { number: "SO-1052", customer: "Harbor Books", ordered: "2026-12-28", shipBy: "2027-01-02", status: "Packing", lines: [line("NTB-11", 10, 6), line("BAG-03", 12, 18), line("PEN-07", 20, 14.25)] },
    { number: "SO-1051", customer: "Northside School", ordered: "2026-12-27", shipBy: "2026-12-30", status: "Ready to ship", lines: [line("PEN-07", 60, 14.25), line("CHR-01", 20, 45), line("ORG-09", 10, 24)] },
    { number: "SO-1048", customer: "Maple Street Cafe", ordered: "2026-12-26", shipBy: "2026-12-29", status: "Packing", lines: [line("MUG-05", 6, 12.75), line("BTL-04", 20, 19.95)] },
    { number: "SO-1047", customer: "Greenleaf Studio", ordered: "2026-12-22", shipBy: "2026-12-30", status: "Shipped", lines: [line("LMP-02", 25, 38), line("ORG-09", 10, 24)] },
    { number: "SO-1046", customer: "Maple Street Cafe", ordered: "2026-12-20", shipBy: "2026-12-26", status: "Shipped", lines: [line("MUG-05", 60, 12.75), line("BTL-04", 10, 19.95)] },
    { number: "SO-1045", customer: "Northside School", ordered: "2026-12-15", shipBy: "2026-12-21", status: "Shipped", lines: [line("CHR-01", 30, 45), line("PEN-07", 50, 14.25), line("ORG-09", 20, 24)] },
    { number: "SO-1042", customer: "Riverside Gym", ordered: "2026-12-10", shipBy: "2026-12-14", status: "Shipped", lines: [line("BTL-04", 47, 19.95)] },
    { number: "SO-1039", customer: "Harbor Books", ordered: "2026-12-01", shipBy: "2026-12-05", status: "Shipped", lines: [line("BAG-03", 40, 18), line("NTB-11", 60, 6)] },
    { number: "SO-1036", customer: "Riverside Gym", ordered: "2026-11-25", shipBy: "2026-11-29", status: "Shipped", lines: [line("BTL-04", 30, 19.95)] },
  ],
  purchaseOrders: [
    { number: "PO-0312", supplier: "Paper & Co. Supply", ordered: "2026-12-29", expected: "2027-01-06", status: "Ordered", lines: [line("NTB-11", 200, 2.85)] },
    { number: "PO-0311", supplier: "Brightline Lighting", ordered: "2026-12-28", expected: "2027-01-04", status: "Ordered", lines: [line("LMP-02", 40, 22)] },
    { number: "PO-0306", supplier: "Clayworks Trading", ordered: "2026-12-05", expected: "2026-12-13", status: "Received", lines: [line("MUG-05", 40, 5)] },
    { number: "PO-0304", supplier: "Paper & Co. Supply", ordered: "2026-11-30", expected: "2026-12-06", status: "Received", lines: [line("PEN-07", 100, 7), line("ORG-09", 40, 11.4)] },
    { number: "PO-0301", supplier: "Brightline Lighting", ordered: "2026-11-26", expected: "2026-12-03", status: "Received", lines: [line("LMP-02", 15, 22)] },
    { number: "PO-0298", supplier: "Cotton Road Textiles", ordered: "2026-11-22", expected: "2026-11-30", status: "Received", lines: [line("BAG-03", 30, 8)] },
  ],
  invoices: [
    { number: "INV-2045", kind: "customer", party: "Greenleaf Studio", order: "SO-1047", issued: "2026-12-30", due: "2027-01-13", total: 1190, payments: [] },
    { number: "INV-2042", kind: "customer", party: "Maple Street Cafe", order: "SO-1046", issued: "2026-12-25", due: "2027-01-08", total: 964.5, payments: [] },
    { number: "INV-2040", kind: "customer", party: "Northside School", order: "SO-1045", issued: "2026-12-20", due: "2027-01-03", total: 2542.5, payments: [{ date: "2026-12-28", amount: 1000, method: "Bank transfer" }] },
    { number: "INV-2036", kind: "customer", party: "Riverside Gym", order: "SO-1042", issued: "2026-12-13", due: "2026-12-27", total: 937.65, payments: [] },
    { number: "INV-2031", kind: "customer", party: "Harbor Books", order: "SO-1039", issued: "2026-12-04", due: "2026-12-18", total: 1080, payments: [] },
    { number: "INV-2028", kind: "customer", party: "Riverside Gym", order: "SO-1036", issued: "2026-11-28", due: "2026-12-12", total: 598.5, payments: [{ date: "2026-12-10", amount: 598.5, method: "Card" }] },
    { number: "BILL-0718", kind: "supplier", party: "Clayworks Trading", order: "PO-0306", issued: "2026-12-13", due: "2027-01-12", total: 200, payments: [] },
    { number: "BILL-0715", kind: "supplier", party: "Paper & Co. Supply", order: "PO-0304", issued: "2026-12-06", due: "2027-01-05", total: 1156, payments: [] },
    { number: "BILL-0712", kind: "supplier", party: "Brightline Lighting", order: "PO-0301", issued: "2026-12-03", due: "2027-01-02", total: 330, payments: [] },
    { number: "BILL-0709", kind: "supplier", party: "Cotton Road Textiles", order: "PO-0298", issued: "2026-11-30", due: "2026-12-30", total: 240, payments: [] },
  ],
  alerts: [
    { sku: "LMP-02", level: "out", date: "2026-12-30", time: "1:55 PM", read: false },
    { sku: "MUG-05", level: "low", date: "2026-12-25", read: false },
    { sku: "BAG-03", level: "low", date: "2026-12-04", read: true },
    { sku: "NTB-11", level: "low", date: "2026-12-04", read: true },
  ],
});

/** Newest first. */
const todaysActivity: Activity[] = [
  { id: "a6", date: records.today, time: "2:41 PM", person: "Marco Silva", area: "Sales", action: "updated", record: "SO-1051, Northside School", detail: "Status: Packing → Ready to ship" },
  { id: "a5", date: records.today, time: "2:18 PM", person: "Ana Reyes", area: "Products", action: "corrected stock of", record: "Ceramic mug", detail: "In stock: 10 → 8 (Broken in storage)",
    products: [productChange(records, "MUG-05", "Stock corrected", { quantity: -2, note: "Broken in storage" })] },
  { id: "a4", date: records.today, time: "1:55 PM", person: "Marco Silva", area: "Sales", action: "shipped", record: "SO-1047, Greenleaf Studio", detail: "Invoice INV-2045 created for $1,190.00",
    products: records.salesOrders.filter((o) => o.number === "SO-1047").flatMap((o) => orderChanges(records, "Sold", o)) },
  { id: "a3", date: records.today, time: "11:30 AM", person: "Marco Silva", area: "Sales", action: "updated", record: "SO-1048, Maple Street Cafe", detail: "Status: New → Packing" },
  { id: "a2", date: records.today, time: "10:05 AM", person: "Priya Shah", area: "Sales", action: "created", record: "SO-1054, Oak & Pine Rentals", detail: "Order total: $829.50" },
  { id: "a1", date: records.today, time: "9:20 AM", person: "Ana Reyes", area: "Products", action: "updated", record: "Canvas tote bag", detail: "Reorder at: 15 → 20",
    products: [productChange(records, "BAG-03", "Details changed", { note: "Reorder at: 15 → 20" })] },
];

export async function getErpData(): Promise<ErpData> {
  return { ...records, activity: [...todaysActivity, ...pastActivity(records)] };
}
