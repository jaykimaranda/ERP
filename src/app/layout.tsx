import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster } from "@/components/erp/toaster";
import { AppShell } from "@/components/app-shell";
import "./globals.css";

const inter = Inter({ variable: "--font-sans", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "Dashboard | Track ERP", template: "%s | Track ERP" },
  description: "Sales, stock, orders and payments at a glance",
  appleWebApp: { title: "Track ERP" }, // The name under the icon on a phone's home screen.
};

export const viewport: Viewport = { viewportFit: "cover", themeColor: "#edf1f8" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${inter.variable} antialiased`}>
      <body>
        <TooltipProvider>
          <Toaster>
            <AppShell>{children}</AppShell>
          </Toaster>
        </TooltipProvider>
      </body>
    </html>
  );
}
