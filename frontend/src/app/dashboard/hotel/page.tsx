// Hotel moderator home. Placeholder by M1; M4 may replace this page.
import type { Metadata } from "next";
import { PageHeader } from "@/components/common/page";
import { SectionOverview } from "@/components/common/section-overview";
import { HOTEL_NAV } from "@/config/nav";

export const metadata: Metadata = { title: "Hotel dashboard" };

export default function Page() {
  return (
    <>
      <PageHeader title="Hotel dashboard" description="Manage your hotel, rooms, policies and reservations." />
      <SectionOverview items={HOTEL_NAV} />
    </>
  );
}
