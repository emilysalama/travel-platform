
import type { Metadata } from "next";

import { PageHeader } from "@/components/common/page";
import { requireUser } from "@/lib/auth/session";
import { RoomsManager } from "@/components/hotel/rooms-manager";

export const metadata: Metadata = {
  title: "Hotel rooms",
  robots: {
    index: false,
    follow: false,
  },
};

export default async function HotelRoomsPage() {
  const user = await requireUser({
    roles: ["hotel_moderator"],
  });

  if (!user.providerId || user.providerType !== "hotel") {
    return (
      <>
        <PageHeader
          title="Hotel rooms"
          description="Manage your hotel's rooms."
        />
        <p className="text-sm text-destructive">
          No hotel is assigned to your account.
        </p>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Hotel rooms"
        description="Create, edit, deactivate, reactivate and delete rooms for your assigned hotel."
      />

      <RoomsManager hotelId={user.providerId} />
    </>
  );
}
