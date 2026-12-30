import type { ReactNode } from "react";
import { LogoMark } from "@/components/erp/logo";
import { Notifications } from "@/components/erp/notifications";
import { Badge } from "@/components/ui/badge";
import { useErp } from "@/lib/store";
import { useAccount } from "@/lib/use-account";

export function PageHeader({ title, description, action, live, home }: { title: string; description: string; action?: ReactNode; /** Never holds sample records. */ live?: boolean; /** Phones have no sidebar, so the first page shows the logo. */ home?: boolean }) {
  const demo = useAccount()?.demo;
  const { samples } = useErp().data;
  return (
    <header className="flex items-center justify-between gap-3">
      {home && <LogoMark className="size-9 max-[359px]:hidden md:hidden" />}
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
          {demo
            ? <Badge variant="outline" className="border-transparent bg-info-soft font-medium text-info">Demo</Badge>
            : samples && !live && <Badge variant="outline" className="bg-card font-normal text-muted-foreground max-[359px]:hidden">Sample data</Badge>}
        </div>
        <p className="text-[13px] text-muted-foreground">{description}</p>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <Notifications />
        {action}
      </div>
    </header>
  );
}
