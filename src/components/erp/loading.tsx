import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

/** Stands in for a page until the records have arrived. */
export function EmptyState({ problem, onRetry }: { problem: string | null; onRetry: () => void }) {
  if (problem) {
    return (
      <Card role="alert" className="items-center gap-3 p-6 text-center text-sm">
        <p className="font-medium">Can&apos;t show your records yet</p>
        <p className="text-muted-foreground">{problem}</p>
        <Button onClick={onRetry}>Try again</Button>
      </Card>
    );
  }
  return (
    <div role="status" className="space-y-4">
      <span className="sr-only">Loading your records</span>
      <Skeleton className="h-10 w-44" />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[0, 1, 2, 3].map((n) => <Skeleton key={n} className="h-24" />)}
      </div>
      <Skeleton className="h-72" />
    </div>
  );
}
