import type { Metadata } from "next";
import { Figtree, Newsreader } from "next/font/google";
import "./globals.css";
import { Providers } from "@/components/providers";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";

// Figtree for text, Newsreader (serif, variable optical size) for headings.
const figtree = Figtree({
  variable: "--font-figtree",
  subsets: ["latin"],
});

const newsreader = Newsreader({
  variable: "--font-newsreader",
  subsets: ["latin"],
  axes: ["opsz"],
});

// Pages set `export const metadata = { title: "..." }`; it becomes "... | Travel Platform"
export const metadata: Metadata = {
  title: { default: "Travel Platform", template: "%s | Travel Platform" },
  description:
    "Search and book flights and hotels, plan day-by-day itineraries with budgets, and share travel stories.",
};

// No cookies are read here, so public pages can stay static/ISR (PDF section 9).
export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // suppressHydrationWarning: next-themes sets the theme class on <html> before React hydrates.
    <html
      lang="en"
      className={`${figtree.variable} ${newsreader.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="min-h-full flex flex-col">
        <Providers>
          <TooltipProvider>
            <SiteHeader />
            <main className="flex flex-1 flex-col">{children}</main>
            <SiteFooter />
            <Toaster richColors closeButton duration={3000} position="top-right" />
          </TooltipProvider>
        </Providers>
      </body>
    </html>
  );
}
