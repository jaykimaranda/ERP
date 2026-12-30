"use client";

import { useState } from "react";
import type { DateRange } from "react-day-picker";
import { ChevronLeft, ChevronRight, Download } from "lucide-react";
import { FileName } from "@/components/erp/file-name";
import { Form, FormDialog, SelectField } from "@/components/erp/form";
import { Calendar } from "@/components/ui/calendar";
import { Button } from "@/components/ui/button";
import { recordExport } from "@/lib/changes";
import { dateToDay, dayToDate, plural } from "@/lib/format";
import { changesIn, customPeriod, firstDay, getPeriod, numberedName, PERIODS, toReport, type PeriodKind } from "@/lib/products-report";
import { useErp } from "@/lib/store";
import { useExport } from "@/lib/use-export";

/** The Download button on the products page, and the dialog where a period is picked. */
export function ProductsDownload() {
  const [open, setOpen] = useState(false);
  const exporter = useExport("csv");

  return (
    <>
      <Button variant="outline" className="bg-card max-md:w-11 max-md:px-0" aria-label="Download products" onClick={() => { exporter.clearMessage(); setOpen(true); }}>
        <Download />
        <span className="max-md:hidden">Download</span>
      </Button>
      <FormDialog
        open={open} onOpenChange={setOpen} title="Download products"
        description="A CSV file for Excel or Google Sheets with products added, stock changes and price changes."
      >
        <PeriodForm exporter={exporter} onDone={() => setOpen(false)} />
      </FormDialog>
    </>
  );
}

function PeriodForm({ exporter, onDone }: { exporter: ReturnType<typeof useExport>; onDone: () => void }) {
  const { data } = useErp();
  const [kind, setKind] = useState<PeriodKind | "Custom">("Weekly");
  const [back, setBack] = useState(0);
  const [range, setRange] = useState<DateRange>();
  const [error, setError] = useState<string | null>(null);

  const custom = kind === "Custom";
  const period = !custom ? getPeriod(kind, data.today, back)
    : range?.from ? customPeriod(dateToDay(range.from), dateToDay(range.to ?? range.from))
    : null;
  const rows = period ? changesIn(data, period) : [];
  const count = rows.length === 0 ? "No product changes" : plural(rows.length, "change");
  const first = firstDay(data);
  const today = dayToDate(data.today);

  async function download() {
    if (!period) return;
    const contents = `${kind}: ${period.label}, ${plural(rows.length, "change")}`;
    // The number is given out when it is saved, so two people never get the same one.
    const failed = await exporter.save(recordExport("products", contents), (saved) => numberedName(saved.lastExport, saved.today), toReport(rows));
    if (failed) setError(failed);
    else onDone();
  }

  const chosen = (
    <p aria-live="polite" className="min-w-0 flex-1 text-center">
      <span className="block font-semibold">{period?.label ?? "Pick a start date"}</span>
      <span className="block text-[13px] text-muted-foreground">
        {!period ? "Then pick an end date"
          : custom && !range?.to ? `${count}. Now pick an end date`
          : period.nickname ? `${period.nickname}: ${count.replace(/^N/, "n")}` : count}
      </span>
    </p>
  );

  return (
    <Form onSubmit={download} error={error} submitLabel="Download CSV" disabled={rows.length === 0}>
      <SelectField
        label="Period" value={kind} options={[...PERIODS, "Custom"].map((p) => ({ value: p, label: p === "Custom" ? "Custom dates" : p }))}
        onValue={(next) => { setKind(next as PeriodKind | "Custom"); setBack(0); }}
      />
      {custom && (
        <Calendar
          // A third tap starts a new range.
          mode="range" selected={range} onSelect={setRange} resetOnSelect
          today={today} defaultMonth={range?.from ?? today} startMonth={dayToDate(first)} endMonth={today}
          disabled={{ after: today }}
        />
      )}
      <div className="flex items-center gap-2 rounded-md bg-secondary p-2">
        {custom ? chosen : (
          <>
            <Button type="button" variant="ghost" size="icon" className="size-11 md:size-8" aria-label="Earlier" disabled={!period || first >= period.start} onClick={() => setBack(back + 1)}>
              <ChevronLeft />
            </Button>
            {chosen}
            <Button type="button" variant="ghost" size="icon" className="size-11 md:size-8" aria-label="Later" disabled={back === 0} onClick={() => setBack(back - 1)}>
              <ChevronRight />
            </Button>
          </>
        )}
      </div>
      <FileName name={numberedName(data.lastExport + 1, data.today)} />
    </Form>
  );
}
