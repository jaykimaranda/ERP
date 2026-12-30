import type { ReactNode } from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export function SectionCard({
  title,
  aside,
  href,
  className,
  children,
}: {
  title: string;
  aside?: string;
  /** Adds a "View all" link. */
  href?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Card className={cn("gap-0 pb-0", className)}>
      <CardHeader className="border-b">
        <CardTitle className="text-sm font-semibold">
          <h2>{title}</h2>
        </CardTitle>
        {(aside || href) && (
          <CardAction className="row-span-1 text-xs leading-5 text-muted-foreground">
            {href ? (
              <Link href={href} aria-label={`View all: ${title}`} className="-m-3 inline-block p-3 text-ring hover:underline">
                View all
              </Link>
            ) : aside}
          </CardAction>
        )}
      </CardHeader>
      <CardContent className="flex-1 px-0">{children}</CardContent>
    </Card>
  );
}
