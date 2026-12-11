import type { Metadata } from "next";
import { requireUser } from "@/lib/auth/session";

// Private section: keep every page out of search engines (PDF section 9).
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function FavouritesLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await requireUser({ roles: ["user"] });
  return children;
}
