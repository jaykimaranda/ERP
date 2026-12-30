import type { Metadata } from "next";
import { PurchaseOrdersView } from "@/components/views/purchase-orders-view";

export const metadata: Metadata = { title: "Purchase orders" };

export default function Page() {
  return <PurchaseOrdersView />;
}
