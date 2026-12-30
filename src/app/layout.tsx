import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster } from "@/components/erp/toaster";
import { AppShell } from "@/components/app-shell";
import { getErpData } from "@/lib/sample-data";
import { ErpProvider } from "@/lib/store";
import "./globals.css";

const inter = Inter({ variable: "--font-sans", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "Dashboard | Small ERP", template: "%s | Small ERP" },
  description: "Sales, stock, orders and payments at a glance",
};

export const viewport: Viewport = { viewportFit: "cover", themeColor: "#edf1f8" };

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const data = await getErpData();

  return (
    <html lang="en" className={`${inter.variable} antialiased`}>
      <body>
        <TooltipProvider>
          <ErpProvider initial={data}>
            <Toaster>
              <AppShell>{children}</AppShell>
            </Toaster>
          </ErpProvider>
        </TooltipProvider>
      </body>
    </html>
  );
}
