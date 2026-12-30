import { cn } from "@/lib/utils";

/** A T whose top bar is a track with a dot moving along it. src/app/icon.svg is the same drawing. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={cn("size-7 shrink-0", className)}>
      <rect width="32" height="32" rx="8" className="fill-primary" />
      <path d="M8 10.5h9.5M15 10.5v13" fill="none" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" className="stroke-primary-foreground" />
      <circle cx="24" cy="10.5" r="2.5" fill="#7ea6f7" />
    </svg>
  );
}

/** The mark with the name next to it. */
export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("flex items-center gap-2.5 font-semibold", className)}>
      <LogoMark />
      Track ERP
    </span>
  );
}
