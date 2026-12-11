// /itineraries/** (M7): registered users only; public ones live under /explore/itineraries
// Guard for this section; the backend still enforces everything (GEN-13).
import type { Metadata } from "next";
import { requireUser } from "@/lib/auth/session";

// Private section: keep every page out of search engines (PDF section 9).
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function Layout({ children }: { children: React.ReactNode }) {
  await requireUser({ roles: ["user"] });
  return children;
}
