// /admin/** guard and navigation (M1). Pages: see ADMIN_NAV in src/config/nav.ts
// Dynamic SSR (PDF section 9): reads the session on every request.
import { PageContainer } from "@/components/common/page";
import { SectionNav } from "@/components/common/section-nav";
import { ADMIN_NAV } from "@/config/nav";
import { requireUser } from "@/lib/auth/session";

export default async function Layout({ children }: { children: React.ReactNode }) {
  await requireUser({ roles: ["admin"] });
  return (
    <PageContainer>
      <SectionNav items={ADMIN_NAV} />
      {children}
    </PageContainer>
  );
}
