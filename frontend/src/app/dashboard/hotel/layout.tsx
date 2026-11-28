// /dashboard/hotel/** guard and navigation (M1). Pages are M4's.
// Dynamic SSR (PDF section 9): reads the session on every request.
import { PageContainer } from "@/components/common/page";
import { SectionNav } from "@/components/common/section-nav";
import { HOTEL_NAV } from "@/config/nav";
import { requireUser } from "@/lib/auth/session";

export default async function Layout({ children }: { children: React.ReactNode }) {
  await requireUser({ roles: ["hotel_moderator"] });
  return (
    <PageContainer>
      <SectionNav items={HOTEL_NAV} />
      {children}
    </PageContainer>
  );
}
