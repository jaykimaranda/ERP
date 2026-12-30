"use client";

import { useState, type ReactNode } from "react";
import { InfoTip } from "@/components/erp/info-tip";
import { Button } from "@/components/ui/button";
import { useSaving } from "@/lib/store";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";

/** Fills the screen on a phone, opens beside the list on wider screens. */
export function DetailSheet({
  open, onOpenChange, title, description, children, actions,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: ReactNode;
  children: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="gap-0 data-[side=right]:w-full data-[side=right]:sm:max-w-md">
        <SheetHeader className="border-b pr-14">
          <SheetTitle className="font-semibold">{title}</SheetTitle>
          <SheetDescription render={<div />} className="flex flex-wrap items-center gap-2 text-[13px]">{description}</SheetDescription>
        </SheetHeader>
        <div className="flex-1 space-y-5 overflow-y-auto p-4">{children}</div>
        {actions && <SheetFooter className="mt-0 border-t pb-[calc(1rem+env(safe-area-inset-bottom))]">{actions}</SheetFooter>}
      </SheetContent>
    </Sheet>
  );
}

export function Facts({ items }: { items: [label: string, value: ReactNode, tip?: string][] }) {
  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
      {items.map(([label, value, tip]) => (
        <div key={label}>
          <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
            {label}
            {tip && <InfoTip about={label}>{tip}</InfoTip>}
          </dt>
          <dd className="font-medium">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function DetailSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="mb-1 text-[13px] font-semibold">{title}</h3>
      {children}
    </section>
  );
}

/** Asks once more before cancelling, because it can't be undone. */
export function CancelButton({ onConfirm }: { onConfirm: () => void }) {
  const [asking, setAsking] = useState(false);
  const saving = useSaving();
  if (!asking) return <Button variant="ghost" className="text-destructive" onClick={() => setAsking(true)}>Cancel order</Button>;
  return (
    <div className="grid grid-cols-2 gap-2">
      <Button variant="outline" onClick={() => setAsking(false)}>Keep order</Button>
      <Button variant="destructive" disabled={saving} onClick={onConfirm}>Yes, cancel it</Button>
    </div>
  );
}
