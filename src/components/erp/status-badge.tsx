import { cn } from "@/lib/utils";

/** One color rule for the whole app. The word always stays beside the color. */
const styles = {
  /** Good or done. */
  good: "bg-success-soft text-success",
  /** Needs attention soon. */
  soon: "bg-warning-soft text-warning",
  /** Late, blocked or out of stock. */
  bad: "bg-destructive-soft text-destructive",
  /** A normal step, nothing to worry about. */
  step: "bg-info-soft text-info",
  /** No longer in use. */
  off: "bg-secondary text-muted-foreground",
};

const tones: Record<string, keyof typeof styles> = {
  "In stock": "good", Shipped: "good", Received: "good", Paid: "good", Active: "good",
  "Low stock": "soon",
  "Out of stock": "bad", Late: "bad",
  New: "step", Packing: "step", "Ready to ship": "step", Ordered: "step", Unpaid: "step", "Part paid": "step",
  Cancelled: "off", Archived: "off", "Switched off": "off",
};

export function StatusBadge({ status }: { status: string }) {
  return (
    <span className={cn("inline-flex rounded-sm px-1.5 py-0.5 text-xs font-medium whitespace-nowrap transition-colors duration-300", styles[tones[status] ?? "off"])}>
      {status}
    </span>
  );
}
