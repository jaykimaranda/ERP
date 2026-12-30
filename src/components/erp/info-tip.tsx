"use client";

import { Popover } from "@base-ui/react/popover";
import { Info } from "lucide-react";

/** A small "i" that explains a word. Opens by tap, mouse or keyboard, because phones have no hover. */
export function InfoTip({ about, children }: { about: string; children: string }) {
  return (
    <Popover.Root>
      <Popover.Trigger
        openOnHover delay={150} aria-label={`What is ${about}?`}
        className="relative inline-flex rounded-full align-middle text-muted-foreground outline-none after:absolute after:-inset-3 hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 md:after:-inset-1.5"
      >
        <Info className="size-3.5" />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner side="top" sideOffset={8} collisionPadding={12} className="isolate z-50">
          <Popover.Popup
            initialFocus={false}
            className="max-w-64 origin-(--transform-origin) rounded-lg bg-primary px-3 py-2.5 text-left text-[13px] leading-snug font-normal text-primary-foreground shadow-md transition-[scale,opacity] duration-100 outline-none data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0"
          >
            <Popover.Description>{children}</Popover.Description>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
