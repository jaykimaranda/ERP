import { Menu } from "@base-ui/react/menu";
import { Ellipsis, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type MenuAction = { label: string; icon: LucideIcon; onSelect: () => void; destructive?: boolean };

/** The ⋯ button at the end of a row. */
export function RowMenu({ label, actions }: { label: string; actions: MenuAction[] }) {
  return (
    <Menu.Root>
      <Menu.Trigger render={<Button variant="ghost" size="icon-sm" aria-label={label} className="text-muted-foreground" />}>
        <Ellipsis />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner align="end" sideOffset={4} className="isolate z-50 outline-none">
          <Menu.Popup className="min-w-44 origin-(--transform-origin) rounded-lg bg-popover p-1 text-popover-foreground shadow-md ring-1 ring-foreground/10 transition-[scale,opacity] duration-100 outline-none data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0">
            {actions.map(({ label: name, icon: Icon, onSelect, destructive }) => (
              <Menu.Item
                key={name}
                onClick={onSelect}
                className={cn(
                  "flex cursor-default items-center gap-2.5 rounded-md px-2.5 py-2.5 text-base outline-none select-none data-highlighted:bg-accent md:py-1.5 md:text-sm",
                  destructive && "text-destructive",
                )}
              >
                <Icon className="size-4" />
                {name}
              </Menu.Item>
            ))}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}
