// /dashboard/airline/** guard and navigation (M1). Pages are M2's.
// Dynamic SSR (PDF section 9): reads the session on every request.
import type { Metadata } from "next";
import { PageContainer } from "@/components/common/page";
import { SectionNav } from "@/components/common/section-nav";
import { AIRLINE_NAV } from "@/config/nav";
import { requireUser } from "@/lib/auth/session";

// Private section: keep every page out of search engines (PDF section 9).
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function Layout({ children }: { children: React.ReactNode }) {
  await requireUser({ roles: ["airline_moderator"] });
  return (
    <PageContainer>
      <SectionNav items={AIRLINE_NAV} />
      {children}
    </PageContainer>
  );
}
