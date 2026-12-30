"use client";

import { Autocomplete } from "@base-ui/react/autocomplete";
import { Plus } from "lucide-react";
import { useRef } from "react";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectGroup, SelectItem, SelectSeparator, SelectTrigger, SelectValue } from "@/components/ui/select";

export type Option = { value: string; label: string };

const ADD = "add-new";

/** The app's own dropdown, so the open list uses our font and colors. */
export function Dropdown({
  id, label, value, onValue, options, placeholder, className, add,
}: {
  id?: string;
  /** Only needed when there is no visible label. */
  label?: string;
  value: string;
  onValue: (value: string) => void;
  options: Option[];
  placeholder?: string;
  className?: string;
  /** A last choice for something that is not in the list. */
  add?: { label: string; onSelect: () => void };
}) {
  const adding = useRef(false);

  function choose(next: string | null) {
    adding.current = next === ADD;
    if (next === ADD) add?.onSelect();
    else if (next !== null) onValue(next);
  }

  return (
    <Select items={options} value={value || null} onValueChange={choose}>
      <SelectTrigger id={id} aria-label={label} className={className}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent
        align="start" alignItemWithTrigger={false}
        // Focus goes to the box for the new entry, not back to the dropdown.
        finalFocus={() => !adding.current}
      >
        <SelectGroup>
          {options.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
        </SelectGroup>
        {add && (
          // Stays in view when the list is long.
          <div className="sticky bottom-0 bg-popover">
            <SelectSeparator className="mx-0 mt-0" />
            <SelectGroup>
              <SelectItem value={ADD} className="text-primary"><Plus />{add.label}</SelectItem>
            </SelectGroup>
          </div>
        )}
      </SelectContent>
    </Select>
  );
}

/** A text box that suggests earlier entries, in the same style as Dropdown. */
export function SuggestInput({
  id, value, onValue, suggestions,
}: {
  id: string;
  value: string;
  onValue: (value: string) => void;
  suggestions: string[];
}) {
  return (
    <Autocomplete.Root items={suggestions} value={value} onValueChange={onValue} openOnInputClick>
      <Autocomplete.Input id={id} render={<Input />} />
      <Autocomplete.Portal>
        <Autocomplete.Positioner sideOffset={4} align="start" className="isolate z-50 data-empty:hidden">
          <Autocomplete.Popup className="max-h-(--available-height) w-(--anchor-width) origin-(--transform-origin) overflow-y-auto transition-[scale,opacity] duration-100 data-starting-style:scale-95 data-starting-style:opacity-0 data-ending-style:scale-95 data-ending-style:opacity-0 rounded-lg bg-popover text-popover-foreground shadow-md ring-1 ring-foreground/10">
            <Autocomplete.List className="p-1">
              {(item: string) => (
                <Autocomplete.Item
                  key={item}
                  value={item}
                  className="cursor-default rounded-md px-2.5 py-2.5 text-base outline-hidden select-none data-highlighted:bg-accent data-highlighted:text-accent-foreground md:py-1.5 md:text-sm"
                >
                  {item}
                </Autocomplete.Item>
              )}
            </Autocomplete.List>
          </Autocomplete.Popup>
        </Autocomplete.Positioner>
      </Autocomplete.Portal>
    </Autocomplete.Root>
  );
}
