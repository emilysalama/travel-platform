
import type { Metadata } from "next";

import { PageHeader } from "@/components/common/page";
import { CreateModeratorForm } from "@/components/admin/create-moderator-form";

export const metadata: Metadata = {
  title: "New moderator",
  robots: {
    index: false,
    follow: false,
  },
};

export default function NewModeratorPage() {
  return (
    <>
      <PageHeader
        title="Create moderator"
        description="Create a hotel or airline moderator and assign them to an active provider."
      />

      <CreateModeratorForm />
    </>
  );
}
