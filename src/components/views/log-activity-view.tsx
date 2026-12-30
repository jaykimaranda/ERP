"use client";

import { useState } from "react";
import { DataList } from "@/components/erp/data-list";
import { DateFilter } from "@/components/erp/date-filter";
import { PageHeader } from "@/components/erp/page-header";
import { matches, Toolbar } from "@/components/erp/toolbar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { formatDays, formatFullDay, inDays, type Days } from "@/lib/format";
import { useErp } from "@/lib/store";
import type { Activity } from "@/lib/types";
import { useAccount } from "@/lib/use-account";

const FILTERS = ["All", "New products", "Products", "Sales", "Buying", "Payments", "Exports", "Users"];

const when = (entry: Activity) => `${formatFullDay(entry.date)}, ${entry.time}`;
const what = (entry: Activity) => `${entry.action[0].toUpperCase()}${entry.action.slice(1)} ${entry.record}`;

/** For admins only. */
export function LogActivityView() {
  const account = useAccount();
  if (account?.role === "admin") return <Log />;
  return (
    <>
      <PageHeader title="Log Activity" description="For admins: who did what, and when" />
      <Card className="p-6 text-center text-sm text-muted-foreground">Only admins can see the log.</Card>
    </>
  );
}

function Log() {
  const { data, arrived, shown } = useErp();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState(FILTERS[0]);
  const [days, setDays] = useState<Days | null>(null);

  const entries = data.activity
    .filter((a) => inDays(a.date, days))
    .filter((a) => matches(search, a.person, what(a), a.detail, when(a)))
    .filter((a) => {
      if (filter === "All") return true;
      if (filter === "New products") return a.area === "Products" && a.action === "added";
      return a.area === filter;
    });

  return (
    <>
      <PageHeader title="Log Activity" description="For admins: who did what, and when" />
      <div className="flex flex-col gap-2 lg:flex-row">
        <Toolbar search={search} onSearch={setSearch} placeholder="Search the log" filter={filter} onFilter={setFilter} options={FILTERS} filterLabel="Show" />
        <DateFilter days={days} onDays={setDays} today={data.today} first={data.activity.at(-1)?.date ?? data.today} />
      </div>
      <DataList
        items={entries}
        resetKey={`${search}|${filter}|${days?.start}|${days?.end}`}
        getKey={(a) => a.id}
        highlight={{ key: arrived.logEntry, as: "new", onShown: () => shown("logEntry") }}
        empty={days ? (
          <>
            <p>{search || filter !== "All" ? "Nothing matches" : "Nothing happened"} {days.start === days.end ? "on" : "from"} {formatDays(days.start, days.end)}.</p>
            <Button variant="outline" className="mt-3" onClick={() => setDays(null)}>Clear dates</Button>
          </>
        ) : "Nothing in the log matches."}
        phone={(a) => ({
          title: what(a),
          wrap: true,
          detail: <>{a.detail}<span className="block">{a.person} · {when(a)}</span></>,
        })}
        columns={[
          { header: "Date and time", cell: (a) => <span className="tabular-nums">{when(a)}</span> },
          { header: "Person", cell: (a) => a.person },
          { header: "What happened", cell: (a) => (
            <div className="whitespace-normal">
              <p className="font-medium">{what(a)}</p>
              <p className="text-muted-foreground">{a.detail}</p>
            </div>
          ) },
        ]}
      />
    </>
  );
}
