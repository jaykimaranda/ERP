"use client";

import { useState } from "react";
import { SectionCard } from "@/components/erp/section-card";
import { CURRENT_PERSON } from "@/lib/erp";
import { formatDay } from "@/lib/format";
import { useErp } from "@/lib/store";
import type { Activity } from "@/lib/types";

const SHOWN = 8;
const initials = (name: string) => name.split(" ").map((part) => part[0]).join("").slice(0, 2);

/** Newest first. Changes made in the app appear here straight away. */
export function ActivityLog({ entries, today }: { entries: Activity[]; today: string }) {
  const { arrived, shown } = useErp();
  const [inView, setInView] = useState<string | null>(null);

  /** On a phone this list is far down the page, so a new entry waits until you scroll to it. */
  function watch(row: HTMLLIElement | null) {
    if (!row) return;
    const observer = new IntersectionObserver(([seen]) => { if (seen.isIntersecting) setInView(arrived.logEntry); });
    observer.observe(row);
    return () => observer.disconnect();
  }

  return (
    <SectionCard title="Log Activity" href="/log-activity">
      <ul className="divide-y">
        {entries.slice(0, SHOWN).map((entry) => (
          <li key={entry.id} ref={entry.id === arrived.logEntry ? watch : undefined} onAnimationEnd={() => shown("logEntry")} className={`${entry.id === arrived.logEntry && entry.id === inView ? "animate-arrive " : ""}flex items-start gap-3 px-4 py-2.5 ${entry.person === CURRENT_PERSON ? "bg-accent/60" : ""}`}>
            <span aria-hidden className="flex size-7 shrink-0 items-center justify-center rounded-full bg-secondary text-[11px] font-medium">
              {initials(entry.person)}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[13px]">
                <span className="font-medium">{entry.person}</span> {entry.action}{" "}
                <span className="font-medium">{entry.record}</span>
              </p>
              <p className="text-xs text-muted-foreground">{entry.detail}</p>
            </div>
            <p className="shrink-0 text-xs text-muted-foreground tabular-nums">{entry.date === today ? entry.time : formatDay(entry.date)}</p>
          </li>
        ))}
      </ul>
    </SectionCard>
  );
}
