import type { Metadata } from "next";
import { SalesOrdersView } from "@/components/views/sales-orders-view";

export const metadata: Metadata = { title: "Sales orders" };

export default function Page() {
  return <SalesOrdersView />;
}
