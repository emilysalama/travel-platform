
import type { Metadata } from "next";

import { PageHeader } from "@/components/common/page";
import { CreateHotelForm } from "@/components/hotel/create-hotel-form";

export const metadata: Metadata = {
  title: "Create hotel",
};

export default function NewHotelPage() {
  return (
    <>
      <PageHeader
        title="Create hotel"
        description="Register a new hotel on the Travel Platform."
      />

      <CreateHotelForm />
    </>
  );
}
