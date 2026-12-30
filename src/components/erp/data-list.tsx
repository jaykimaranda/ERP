"use client";

import { InfoTip } from "@/components/erp/info-tip";
import { useRef, type ReactNode } from "react";
import { Pagination, usePages } from "@/components/erp/pagination";
import { cn } from "@/lib/utils";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export type Column<T> = { header: string; /** Explains the header. */ tip?: string; cell: (item: T) => ReactNode; right?: boolean; /** Only shown when there is plenty of room. */ extra?: boolean };

/** What each row shows on a phone: two lines on the left, two on the right. `wrap` shows a long title in full. */
export type PhoneRow = { title: string; detail: ReactNode; value?: ReactNode; status?: ReactNode; wrap?: boolean };

export function DataList<T>({
  items, getKey, columns, phone, onOpen, empty, resetKey = "", highlight, menu,
}: {
  items: T[];
  getKey: (item: T) => string;
  /** The first column opens the row, so keep it plain text. */
  columns: Column<T>[];
  phone: (item: T) => PhoneRow;
  onOpen?: (item: T) => void;
  empty: ReactNode;
  /** A ⋯ button at the end of each row. */
  menu?: (item: T) => ReactNode;
  /** The current search and filter. Changing it goes back to page 1. */
  resetKey?: string;
  /** Draws attention to one row, once: a row that is new, or one that has just changed. */
  highlight?: { key: string | null; as: "new" | "changed"; onShown: () => void };
}) {
  const top = useRef<HTMLDivElement>(null);
  const { visible, ...pages } = usePages(items, resetKey);

  /** Brings the first row back into view if it was scrolled past. */
  function showTop() {
    if (top.current && top.current.getBoundingClientRect().top < 0) top.current.scrollIntoView();
  }

  const highlighted = (item: T) =>
    highlight && getKey(item) === highlight.key
      ? { className: highlight.as === "new" ? "animate-arrive" : "animate-flash", onAnimationEnd: highlight.onShown }
      : undefined;

  if (items.length === 0) {
    return <Card className="p-6 text-center text-sm text-muted-foreground">{empty}</Card>;
  }

  return (
    <Card ref={top} className="scroll-mt-4 gap-0 py-0">
      <ul className="divide-y md:hidden">
        {visible.map((item) => {
          const row = phone(item);
          const content = (
            <>
              <span className="min-w-0 flex-1">
                <span className={cn("block text-[15px] font-medium", !row.wrap && "truncate")}>{row.title}</span>
                <span className="block text-[13px] text-muted-foreground">{row.detail}</span>
              </span>
              {row.value !== undefined && (
                <span className="flex shrink-0 flex-col items-end gap-1">
                  <span className="text-[15px] font-medium tabular-nums">{row.value}</span>
                  {row.status}
                </span>
              )}
            </>
          );
          const layout = "flex w-full items-start gap-3 px-4 py-3 text-left";
          return (
            <li key={getKey(item)} onAnimationEnd={highlighted(item)?.onAnimationEnd} className={cn("flex items-center", highlighted(item)?.className)}>
              {onOpen ? (
                <button type="button" onClick={() => onOpen(item)} className={cn(layout, "transition-colors outline-none focus-visible:bg-accent active:bg-accent")}>
                  {content}
                </button>
              ) : (
                <div className={layout}>{content}</div>
              )}
              {menu && <div className="-ml-3 shrink-0 pr-1">{menu(item)}</div>}
            </li>
          );
        })}
      </ul>

      <div className="hidden md:block">
        <Table className="text-[13px]">
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              {columns.map((c) => (
                <TableHead key={c.header} className={cn("px-2.5 first:pl-4 lg:px-4 text-xs font-normal text-muted-foreground", c.right && "text-right", c.extra && "hidden xl:table-cell")}>
                  {c.header}
                  {c.tip && <span className="ml-1.5"><InfoTip about={c.header}>{c.tip}</InfoTip></span>}
                </TableHead>
              ))}
              {menu && <TableHead className="w-12"><span className="sr-only">Actions</span></TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {visible.map((item) => (
              <TableRow key={getKey(item)} onAnimationEnd={highlighted(item)?.onAnimationEnd} className={cn(onOpen && "cursor-pointer", highlighted(item)?.className)} onClick={() => onOpen?.(item)}>
                {columns.map((c, i) => (
                  <TableCell key={c.header} className={cn("px-2.5 first:pl-4 lg:px-4 py-2.5", c.right && "text-right tabular-nums", c.extra && "hidden xl:table-cell")}>
                    {i === 0 && onOpen ? (
                      <button
                        type="button"
                        className="rounded-sm font-medium outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                        onClick={(event) => { event.stopPropagation(); onOpen(item); }}
                      >
                        {c.cell(item)}
                      </button>
                    ) : c.cell(item)}
                  </TableCell>
                ))}
                {menu && <TableCell className="py-0 pr-3 text-right" onClick={(event) => event.stopPropagation()}>{menu(item)}</TableCell>}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <Pagination pages={pages} onMove={showTop} />
    </Card>
  );
}
