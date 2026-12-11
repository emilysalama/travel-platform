// /notifications (M6): any logged-in account
// Guard for this section; the backend still enforces everything (GEN-13).
import type { Metadata } from "next";
import { requireUser } from "@/lib/auth/session";

// Private section: keep every page out of search engines (PDF section 9).
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function Layout({ children }: { children: React.ReactNode }) {
  await requireUser();
  return children;
}
