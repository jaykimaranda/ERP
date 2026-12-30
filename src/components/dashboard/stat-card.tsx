import Link from "next/link";
import { cn } from "@/lib/utils";
import { Card, CardContent } from "@/components/ui/card";

const tones = {
  neutral: "text-muted-foreground",
  good: "text-success",
  soon: "text-warning",
  bad: "text-destructive",
};

export function StatCard({
  href,
  label,
  value,
  note,
  tone = "neutral",
  className,
}: {
  /** The page with the details behind this number. */
  href?: string;
  label: string;
  value: string;
  note: string;
  tone?: keyof typeof tones;
  className?: string;
}) {
  return (
    <Card className={cn("relative transition-colors", href && "hover:bg-muted active:bg-accent", className)}>
      <CardContent className="space-y-1">
        <p className="text-[13px] text-muted-foreground">{href ? <Link href={href} className="outline-none after:absolute after:inset-0 focus-visible:underline">{label}</Link> : label}</p>
        <p className="text-xl font-semibold min-[375px]:text-2xl tracking-tight">{value}</p>
        <p className={cn("text-xs", tones[tone])}>{note}</p>
      </CardContent>
    </Card>
  );
}
