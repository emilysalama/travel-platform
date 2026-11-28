// Admin home (M1)
import type { Metadata } from "next";
import { PageHeader } from "@/components/common/page";
import { SectionOverview } from "@/components/common/section-overview";
import { ADMIN_NAV } from "@/config/nav";

export const metadata: Metadata = { title: "Admin" };

export default function Page() {
  return (
    <>
      <PageHeader title="Admin" description="Manage accounts, providers, bookings and content." />
      <SectionOverview items={ADMIN_NAV} />
    </>
  );
}
