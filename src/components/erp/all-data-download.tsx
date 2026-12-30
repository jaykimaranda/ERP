"use client";

import { useState } from "react";
import type { DateRange } from "react-day-picker";
import { strToU8, zipSync } from "fflate";
import { Download } from "lucide-react";
import { quickDays } from "@/components/erp/date-filter";
import { FileName } from "@/components/erp/file-name";
import { Form, FormDialog, SelectField } from "@/components/erp/form";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { recordExport } from "@/lib/changes";
import { allData, firstDayOfData, reportName } from "@/lib/all-data";
import { dateToDay, dayToDate, formatCount, formatDays, type Days } from "@/lib/format";
import { useErp } from "@/lib/store";
import { useExport } from "@/lib/use-export";

const ALL = "All dates";
const CUSTOM = "Custom dates";

/** The Download all button on the dashboard: the whole ERP as one ZIP of CSV files. */
export function AllDataDownload() {
  const [open, setOpen] = useState(false);
  const exporter = useExport("zip");

  return (
    <>
      <Button variant="outline" className="bg-card max-md:w-11 max-md:px-0" aria-label="Download all data" onClick={() => { exporter.clearMessage(); setOpen(true); }}>
        <Download />
        <span className="max-md:hidden">Download all</span>
      </Button>
      <FormDialog
        open={open} onOpenChange={setOpen} title="Download all data"
        description="One ZIP with a CSV file for each part below, for Excel or Google Sheets."
      >
        <ReportForm exporter={exporter} onDone={() => setOpen(false)} />
      </FormDialog>
    </>
  );
}

function ReportForm({ exporter, onDone }: { exporter: ReturnType<typeof useExport>; onDone: () => void }) {
  const { data } = useErp();
  const [choice, setChoice] = useState(ALL);
  const [range, setRange] = useState<DateRange>();
  const [error, setError] = useState<string | null>(null);
  const quick = quickDays(data.today);
  const today = dayToDate(data.today);

  const custom = choice === CUSTOM;
  const picked: Days | undefined = custom
    ? range?.from && { start: dateToDay(range.from), end: dateToDay(range.to ?? range.from) }
    : quick.find((q) => q.label === choice)?.days;
  const waiting = custom && !picked;
  const files = allData(data, picked ?? null);
  const name = reportName(picked ?? null, data.today);
  const nothing = files.every((f) => f.current || f.count === 0);

  async function download() {
    const zip = zipSync(Object.fromEntries(files.map((f) => [f.name, strToU8(f.csv)])));
    const contents = `All data, ${picked ? formatDays(picked.start, picked.end) : "all dates"}`;
    const failed = await exporter.save(recordExport("all", contents, name), () => name, zip);
    if (failed) setError(failed);
    else onDone();
  }

  return (
    <Form onSubmit={download} error={error} submitLabel="Download ZIP" disabled={waiting}>
      <SelectField
        label="Dates" value={choice} onValue={setChoice}
        options={[ALL, ...quick.map((q) => q.label), CUSTOM].map((o) => ({ value: o, label: o }))}
      />
      {custom && (
        <Calendar
          // A third tap starts a new range.
          mode="range" selected={range} onSelect={setRange} resetOnSelect
          today={today} defaultMonth={range?.to ?? today} startMonth={dayToDate(firstDayOfData(data))} endMonth={today}
          disabled={{ after: today }}
        />
      )}
      <div className="rounded-md bg-secondary p-3">
        <p aria-live="polite" className="text-center font-semibold">
          {waiting ? "Pick a start date, then an end date" : picked ? formatDays(picked.start, picked.end) : ALL}
        </p>
        {!waiting && (
          <>
            <ul className="mt-2 grid grid-cols-2 gap-x-6 gap-y-1 text-[13px]">
              {files.map((f) => (
                <li key={f.name} className="flex justify-between gap-2">
                  <span>{f.label}</span>
                  <span className="text-muted-foreground tabular-nums">{formatCount(f.count)}</span>
                </li>
              ))}
            </ul>
            {picked && (
              <p className="mt-2 text-[13px] text-muted-foreground">
                {nothing ? "Nothing else happened on these dates. " : ""}Products are always listed as they are now.
              </p>
            )}
          </>
        )}
      </div>
      {!waiting && <FileName name={name} />}
    </Form>
  );
}
