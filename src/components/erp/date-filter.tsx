"use client";

import { useState } from "react";
import type { DateRange } from "react-day-picker";
import { CalendarDays, X } from "lucide-react";
import { Form, FormDialog } from "@/components/erp/form";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { addDays, dateToDay, dayToDate, formatDays, type Days } from "@/lib/format";

export const quickDays = (today: string): { label: string; days: Days }[] => [
  { label: "Today", days: { start: today, end: today } },
  { label: "Last 7 days", days: { start: addDays(today, -6), end: today } },
  { label: "This month", days: { start: `${today.slice(0, 7)}-01`, end: today } },
];

/** A button that filters a list by date: a quick choice, or any from and to date. */
export function DateFilter({ days, onDays, today, first }: {
  days: Days | null;
  onDays: (days: Days | null) => void;
  today: string;
  /** The oldest day in the list. */
  first: string;
}) {
  const [open, setOpen] = useState(false);
  const choose = (next: Days | null) => { onDays(next); setOpen(false); };

  return (
    <div className="flex gap-2">
      <Button variant="outline" className="min-w-0 flex-1 justify-start bg-card font-normal md:flex-none" onClick={() => setOpen(true)}>
        <CalendarDays className="text-muted-foreground" />
        <span className="truncate"><span className="sr-only">Dates: </span>{days ? formatDays(days.start, days.end) : "Any date"}</span>
      </Button>
      {days && (
        <Button variant="outline" size="icon" className="size-11 bg-card md:size-8" aria-label="Clear dates" onClick={() => onDays(null)}>
          <X />
        </Button>
      )}
      <FormDialog open={open} onOpenChange={setOpen} title="Filter by date" description="Pick a start date and an end date. Both days are included.">
        <DaysForm days={days} onDays={choose} today={today} first={first} />
      </FormDialog>
    </div>
  );
}

function DaysForm({ days, onDays, today, first }: Parameters<typeof DateFilter>[0]) {
  const [range, setRange] = useState<DateRange | undefined>(
    days ? { from: dayToDate(days.start), to: dayToDate(days.end) } : undefined,
  );
  const picked = range?.from && { start: dateToDay(range.from), end: dateToDay(range.to ?? range.from) };
  const last = dayToDate(today);

  return (
    <Form onSubmit={() => picked && onDays(picked)} submitLabel="Show these dates" disabled={!picked}>
      <div className="grid grid-cols-3 gap-2">
        {quickDays(today).map(({ label, days: choice }) => (
          <Button key={label} type="button" variant="outline" className="px-1" onClick={() => onDays(choice)}>{label}</Button>
        ))}
      </div>
      <Calendar
        // A third tap starts a new range.
        mode="range" selected={range} onSelect={setRange} resetOnSelect
        today={last} defaultMonth={range?.to ?? last} startMonth={dayToDate(first)} endMonth={last}
        disabled={{ after: last }}
      />
      <p aria-live="polite" className="rounded-md bg-secondary p-2 text-center">
        <span className="block font-semibold">{picked ? formatDays(picked.start, picked.end) : "Pick a start date"}</span>
        <span className="block text-[13px] text-muted-foreground">
          {!picked ? "Then pick an end date" : range?.to ? "Tap a day to start again" : "Pick an end date, or show just this day"}
        </span>
      </p>
    </Form>
  );
}
