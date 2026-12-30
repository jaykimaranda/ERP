"use client";

import type { CSSProperties, ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { FileText, History, Users, LayoutDashboard, Package, ShoppingCart, Truck, type LucideIcon } from "lucide-react";
import { AccountBar } from "@/components/erp/account-menu";
import { EntryScreen } from "@/components/erp/entry-screen";
import { LoginView } from "@/components/views/login-view";
import { SetupView } from "@/components/views/setup-view";
import { Button } from "@/components/ui/button";
import { checkSession } from "@/lib/accounts";
import { ErpProvider } from "@/lib/store";
import { useSession } from "@/lib/use-account";
import { cn } from "@/lib/utils";
import {
  Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupContent, SidebarGroupLabel, SidebarHeader, SidebarInset,
  SidebarMenu, SidebarMenuButton, SidebarMenuItem, SidebarProvider,
} from "@/components/ui/sidebar";

const nav = [
  { href: "/", label: "Dashboard", short: "Home", icon: LayoutDashboard },
  { href: "/products", label: "Products and stock", short: "Products", icon: Package },
  { href: "/sales-orders", label: "Sales orders", short: "Sales", icon: ShoppingCart },
  { href: "/purchase-orders", label: "Purchase orders", short: "Buying", icon: Truck },
  { href: "/invoices", label: "Invoices and payments", short: "Invoices", icon: FileText },
];

function SidebarLink({ href, label, icon: Icon, isActive }: { href: string; label: string; icon: LucideIcon; isActive: boolean }) {
  return (
    <SidebarMenuItem>
      <SidebarMenuButton isActive={isActive} aria-current={isActive ? "page" : undefined} render={<Link href={href} />}>
        <Icon />
        <span>{label}</span>
      </SidebarMenuButton>
    </SidebarMenuItem>
  );
}

/** Phones get a bottom bar within thumb reach. Wider screens get a sidebar. */
export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const session = useSession();

  // Blank for a moment while the browser is checked, so the wrong screen never flashes by.
  if (session.status === "checking") return null;
  if (session.status === "setup") return <SetupView url={session.url} />;
  if (session.status === "out") return <LoginView note={session.note} demo={session.demo} />;
  if (session.status === "offline") {
    return (
      <EntryScreen title="Can't open the ERP yet" text={session.message}>
        <Button className="w-full" onClick={() => void checkSession()}>Try again</Button>
      </EntryScreen>
    );
  }
  const { account } = session;

  return (
    <SidebarProvider style={{ "--sidebar-width": "14.5rem" } as CSSProperties}>
      <div className="hidden md:block">
        <Sidebar collapsible="none" className="sticky top-0 h-svh border-r">
          <SidebarHeader className="h-16 justify-center border-b px-4">
            <span className="text-base font-semibold">Small ERP</span>
          </SidebarHeader>
          <SidebarContent>
            <SidebarGroup>
              <SidebarGroupContent>
                <SidebarMenu className="gap-1">
                  {nav.map((page) => <SidebarLink key={page.href} {...page} isActive={pathname === page.href} />)}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
            {account.role === "admin" && <SidebarGroup>
              <SidebarGroupLabel>Admin</SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu className="gap-1">
                  <SidebarLink href="/users" label="Users" icon={Users} isActive={pathname === "/users"} />
                  <SidebarLink href="/log-activity" label="Log Activity" icon={History} isActive={pathname === "/log-activity"} />
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>}
          </SidebarContent>
          <SidebarFooter className="border-t px-4 py-3"><AccountBar /></SidebarFooter>
        </Sidebar>
      </div>

      <SidebarInset className="min-w-0">
        <div className="mx-auto w-full max-w-7xl space-y-3 p-4 *:animate-enter pb-[calc(5rem+env(safe-area-inset-bottom))] md:space-y-4 md:p-6">
          {/* A new person starts from nothing, so they never see what the last one could. */}
          <ErpProvider key={account.id}>{children}</ErpProvider>
        </div>
      </SidebarInset>

      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t bg-card pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        {nav.map(({ href, short, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            aria-current={pathname === href ? "page" : undefined}
            className={cn(
              "flex h-14 flex-col items-center justify-center gap-1 text-[11px] transition-[color,scale] duration-150 outline-none focus-visible:bg-accent active:scale-95",
              pathname === href ? "font-semibold text-ring" : "text-muted-foreground",
            )}
          >
            <Icon className="size-5" />
            {short}
          </Link>
        ))}
      </nav>
    </SidebarProvider>
  );
}
