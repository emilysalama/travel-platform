// Airline moderator home. Placeholder by M1; M2 may replace this page.
import type { Metadata } from "next";
import { PageHeader } from "@/components/common/page";
import { SectionOverview } from "@/components/common/section-overview";
import { AIRLINE_NAV } from "@/config/nav";

export const metadata: Metadata = { title: "Airline dashboard" };

export default function Page() {
  return (
    <>
      <PageHeader title="Airline dashboard" description="Manage your airline profile and flights." />
      <SectionOverview items={AIRLINE_NAV} />
    </>
  );
}
