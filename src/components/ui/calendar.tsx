"use client"

import { DayPicker, type DayPickerProps } from "react-day-picker"
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react"

import { cn } from "@/lib/utils"

const arrow =
  "inline-flex size-11 items-center justify-center rounded-lg outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 aria-disabled:pointer-events-none aria-disabled:opacity-40 md:size-8"

/** A month calendar in the app's own font and colors. Weeks start on Monday. */
function Calendar({ className, classNames, ...props }: DayPickerProps) {
  return (
    <DayPicker
      weekStartsOn={1}
      // Always six rows, so that the arrows don't move when the month changes.
      fixedWeeks
      className={cn("select-none", className)}
      classNames={{
        months: "relative",
        nav: "absolute inset-x-0 top-0 flex justify-between",
        button_previous: arrow,
        button_next: arrow,
        month_caption: "flex h-11 items-center justify-center font-semibold md:h-8",
        month_grid: "mt-1 w-full table-fixed border-collapse",
        weekday: "h-7 text-xs font-normal text-muted-foreground",
        day: "h-10 p-0 text-center tabular-nums md:h-8",
        day_button:
          "relative size-full rounded-md text-base outline-none hover:bg-accent focus-visible:z-10 focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none md:text-sm",
        today: "font-bold text-primary",
        disabled: "text-muted-foreground opacity-40",
        range_start: "rounded-l-md bg-accent *:bg-primary *:text-primary-foreground *:hover:bg-primary",
        range_end: "rounded-r-md bg-accent *:bg-primary *:text-primary-foreground *:hover:bg-primary",
        range_middle: "bg-accent",
        ...classNames,
      }}
      components={{
        Chevron: ({ orientation }) =>
          orientation === "left" ? <ChevronLeftIcon className="size-4" /> : <ChevronRightIcon className="size-4" />,
      }}
      {...props}
    />
  )
}

export { Calendar }
