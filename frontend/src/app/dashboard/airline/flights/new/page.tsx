// FLT-03 create flight (M2 Halla). The /dashboard/airline layout already checks the
// airline_moderator role on the server (Dynamic SSR); the form itself is a client component.
import type { Metadata } from "next";
import { CreateFlightForm } from "@/components/airline/create-flight-form";
import { PageHeader } from "@/components/common/page";

export const metadata: Metadata = { title: "New flight" };

export default function NewFlightPage() {
  return (
    <>
      <PageHeader
        title="New flight"
        description="Enter each time in the local time of its airport. Flights can only use airports from the list."
      />
      <CreateFlightForm />
    </>
  );
}
