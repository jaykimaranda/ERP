import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export type RecordRow = {
  id: string;
  title: string;
  detail: string;
  value: ReactNode;
  status: string;
  /** "soon" needs attention soon, "bad" is late or blocked. */
  tone?: "soon" | "bad";
};

const tones = { neutral: "text-muted-foreground", soon: "text-warning", bad: "text-destructive" };

const SHOWN = 5;

/** Shows the most urgent rows. The full list is on its own page. */
export function RecordList({ rows, empty }: { rows: RecordRow[]; empty: string }) {
  if (rows.length === 0) {
    return <p className="p-4 text-sm text-muted-foreground">{empty}</p>;
  }

  return (
    <ul className="divide-y">
      {rows.slice(0, SHOWN).map((row) => (
        <li key={row.id} className="flex items-start justify-between gap-4 px-4 py-2.5">
          <div className="min-w-0">
            <p className="truncate text-[13px] font-medium">{row.title}</p>
            <p className="text-xs text-muted-foreground">{row.detail}</p>
          </div>
          <div className="shrink-0 text-right">
            <p className="text-[13px] font-medium tabular-nums">{row.value}</p>
            <p className={cn("text-xs", tones[row.tone ?? "neutral"])}>
              {row.status}
            </p>
          </div>
        </li>
      ))}
      {rows.length > SHOWN && (
        <li className="px-4 py-2.5 text-xs text-muted-foreground">{rows.length - SHOWN} more</li>
      )}
    </ul>
  );
}
