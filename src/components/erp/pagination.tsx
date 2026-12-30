"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Dropdown } from "@/components/erp/dropdown";
import { Button } from "@/components/ui/button";

const PAGE_SIZES = [10, 20, 50, 100];

/** Splits a list into pages. Goes back to page 1 whenever `resetKey` changes. */
export function usePages<T>(items: T[], resetKey: string) {
  const [size, setSize] = useState(PAGE_SIZES[0]);
  const [wanted, setWanted] = useState(1);
  const [lastKey, setLastKey] = useState(resetKey);
  if (lastKey !== resetKey) {
    setLastKey(resetKey);
    setWanted(1);
  }
  const pageCount = Math.max(1, Math.ceil(items.length / size));
  const page = Math.min(wanted, pageCount);
  const start = (page - 1) * size;

  return {
    visible: items.slice(start, start + size),
    page,
    pageCount,
    size,
    total: items.length,
    from: start + 1,
    to: Math.min(start + size, items.length),
    setPage: setWanted,
    setSize: (next: number) => { setSize(next); setWanted(1); },
  };
}

type Pages = Omit<ReturnType<typeof usePages>, "visible">;

/** Hidden when everything already fits on the smallest page. */
export function Pagination({ pages, onMove }: { pages: Pages; onMove: () => void }) {
  if (pages.total <= PAGE_SIZES[0]) return null;
  const move = (page: number) => { pages.setPage(page); onMove(); };

  return (
    <nav aria-label="Pages" className="flex flex-col gap-3 border-t px-4 py-3 md:flex-row md:items-center md:justify-between md:py-2.5">
      <div className="flex items-center justify-between gap-3 text-[13px] text-muted-foreground">
        <p aria-live="polite" className="tabular-nums">{pages.from}-{pages.to} of {pages.total}</p>
        <Dropdown
          label="Items per page"
          className="w-36"
          value={String(pages.size)}
          onValue={(size) => { pages.setSize(Number(size)); onMove(); }}
          options={PAGE_SIZES.map((n) => ({ value: String(n), label: `${n} per page` }))}
        />
      </div>
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
        <Button variant="outline" disabled={pages.page === 1} onClick={() => move(pages.page - 1)}>
          <ChevronLeft /> Previous
        </Button>
        <span className="text-[13px] text-muted-foreground tabular-nums">Page {pages.page} of {pages.pageCount}</span>
        <Button variant="outline" disabled={pages.page === pages.pageCount} onClick={() => move(pages.page + 1)}>
          Next <ChevronRight />
        </Button>
      </div>
    </nav>
  );
}
