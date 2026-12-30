import type { Metadata } from "next";
import { LogActivityView } from "@/components/views/log-activity-view";

export const metadata: Metadata = { title: "Log Activity" };

export default function Page() {
  return <LogActivityView />;
}
