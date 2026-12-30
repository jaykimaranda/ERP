// SAMPLE DATA ONLY. Writes the older log entries from the sample records, so
// that the log and the records always agree.
import { orderChanges, orderTotal, productChange } from "@/lib/erp";
import { formatMoney } from "@/lib/format";
import type { Activity, ErpData } from "@/lib/types";

const ADDED_ON = ["2026-02-09", "2026-03-16", "2026-04-13", "2026-05-04", "2026-06-01", "2026-06-22"];

/** Made-up times between 9 AM and 4 PM. */
function sampleTime(n: number) {
  const minutes = 540 + ((n * 37) % 420);
  const hour = Math.floor(minutes / 60);
  return `${hour > 12 ? hour - 12 : hour}:${String(minutes % 60).padStart(2, "0")} ${hour < 12 ? "AM" : "PM"}`;
}

/** Everything before today, newest first. */
export function pastActivity(data: Omit<ErpData, "activity">): Activity[] {
  const entries: Omit<Activity, "id" | "time">[] = [];

  data.products.forEach((p, i) => entries.push({
    date: ADDED_ON[i % ADDED_ON.length], person: "Ana Reyes", area: "Products",
    action: "added", record: p.name, detail: `Price: ${formatMoney(p.price)}`,
    products: [productChange(data, p.sku, "Added", { newPrice: p.price, newCost: p.cost })],
  }));
  entries.push({
    date: "2026-07-01", person: "Ana Reyes", area: "Products",
    action: "counted stock of", record: `${data.products.length} products`, detail: "Opening count",
    products: data.movements.filter((m) => m.note === "Opening count")
      .map((m) => productChange(data, m.sku, "Stock corrected", { quantity: m.change, note: m.note })),
  });
  for (const o of data.salesOrders) {
    const record = `${o.number}, ${o.customer}`;
    entries.push({
      date: o.ordered, person: "Priya Shah", area: "Sales",
      action: "created", record, detail: `Order total: ${formatMoney(orderTotal(o.lines))}`,
    });
    const invoice = data.invoices.find((i) => i.order === o.number);
    if (invoice) entries.push({
      date: invoice.issued, person: "Marco Silva", area: "Sales",
      action: "shipped", record, detail: `Invoice ${invoice.number} created for ${formatMoney(invoice.total)}`,
      products: orderChanges(data, "Sold", o),
    });
  }
  for (const o of data.purchaseOrders) {
    const record = `${o.number}, ${o.supplier}`;
    entries.push({
      date: o.ordered, person: "Priya Shah", area: "Buying",
      action: "created", record, detail: `Order total: ${formatMoney(orderTotal(o.lines))}`,
    });
    const bill = data.invoices.find((i) => i.order === o.number);
    if (bill) entries.push({
      date: bill.issued, person: "Ana Reyes", area: "Buying",
      action: "received", record, detail: `Bill ${bill.number} created for ${formatMoney(bill.total)}`,
      products: orderChanges(data, "Received", o),
    });
  }
  for (const i of data.invoices) {
    let left = i.total;
    for (const p of i.payments) {
      left -= p.amount;
      entries.push({
        date: p.date, person: "Priya Shah", area: "Payments",
        action: i.kind === "customer" ? "recorded a payment from" : "recorded a payment to",
        record: `${i.party}, ${i.number}`, detail: `Paid ${formatMoney(p.amount)}, ${formatMoney(left)} left`,
      });
    }
  }

  const minutes = (time: string) => new Date(`2000-01-01 ${time}`).getTime();
  return entries
    .filter((e) => e.date < data.today)
    .map((e, i) => ({ ...e, id: `past-${i}`, time: sampleTime(i) }))
    .sort((a, b) => b.date.localeCompare(a.date) || minutes(b.time) - minutes(a.time));
}
