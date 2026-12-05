// FLT-01 admin: create an airline (M2 Halla). The /admin layout checks the admin role on the
// server (Dynamic SSR); the form is a client component.
import type { Metadata } from "next";
import { CreateAirlineForm } from "@/components/airline/create-airline-form";
import { PageHeader } from "@/components/common/page";

export const metadata: Metadata = { title: "New airline" };

export default function NewAirlinePage() {
  return (
    <>
      <PageHeader title="New airline" description="Create an airline profile. Its moderator adds the logo and flights." />
      <CreateAirlineForm />
    </>
  );
}
