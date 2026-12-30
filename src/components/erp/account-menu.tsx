"use client";

import { useRouter } from "next/navigation";
import { Toast } from "@base-ui/react/toast";
import { History, LogOut, Users } from "lucide-react";
import { RowMenu } from "@/components/erp/row-menu";
import { Button } from "@/components/ui/button";
import { logOut, ROLES } from "@/lib/accounts";
import { initials, useAccount } from "@/lib/use-account";

function useLogOut() {
  const { close } = Toast.useToastManager();
  // A message such as "Undo" belongs to the person who is leaving.
  return () => { close(); void logOut(); };
}

/** Phones: a round button on the dashboard, because the bottom bar is full. */
export function AccountMenu() {
  const account = useAccount();
  const router = useRouter();
  const leave = useLogOut();
  if (!account) return null;

  return (
    <RowMenu
      label={`Account: ${account.name}`}
      trigger={<span aria-hidden className="text-[13px] font-semibold">{initials(account.name)}</span>}
      heading={<><span className="block font-medium">{account.name}</span><span className="block text-[13px] text-muted-foreground">{ROLES[account.role]}</span></>}
      actions={[
        ...(account.role === "admin" ? [{ label: "Users", icon: Users, onSelect: () => router.push("/users") }, { label: "Log Activity", icon: History, onSelect: () => router.push("/log-activity") }] : []),
        { label: "Log out", icon: LogOut, onSelect: leave },
      ]}
    />
  );
}

/** Wider screens: who is logged in, at the bottom of the sidebar. */
export function AccountBar() {
  const account = useAccount();
  const leave = useLogOut();
  if (!account) return null;

  return (
    <div className="flex items-center gap-2.5">
      <span aria-hidden className="flex size-8 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-medium">{initials(account.name)}</span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[13px] font-medium">{account.name}</p>
        <p className="text-xs text-muted-foreground">{ROLES[account.role]}</p>
      </div>
      <Button variant="ghost" size="icon-sm" aria-label="Log out" title="Log out" className="text-muted-foreground" onClick={leave}><LogOut /></Button>
    </div>
  );
}
