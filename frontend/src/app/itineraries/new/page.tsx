import type { Metadata } from "next";

import { PageContainer, PageHeader } from "@/components/common/page";
import { CreateItineraryForm } from "@/components/itineraries/create-itinerary-form";

// Behind the /itineraries guard (dynamic); the form itself is a client component.
export const metadata: Metadata = { title: "New itinerary" };

export default function NewItineraryPage() {
  return (
    <PageContainer className="max-w-2xl">
      <PageHeader
        title="New itinerary"
        description="Start with a title, the countries you're visiting and a start date. You'll add days and activities next."
      />
      <CreateItineraryForm />
    </PageContainer>
  );
}