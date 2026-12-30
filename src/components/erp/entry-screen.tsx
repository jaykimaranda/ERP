import type { ReactNode } from "react";
import { Logo } from "@/components/erp/logo";
import { Card, CardContent } from "@/components/ui/card";

/** The centered card that stands in for the whole app: log in, first setup, or no connection. */
export function EntryScreen({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
      <div className="w-full max-w-sm animate-enter space-y-4">
        <Logo className="justify-center text-xl tracking-tight" />
        <Card>
          <CardContent className="space-y-4">
            <div className="space-y-1">
              <h1 className="text-base font-semibold">{title}</h1>
              <p className="text-[13px] text-muted-foreground">{text}</p>
            </div>
            {children}
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
