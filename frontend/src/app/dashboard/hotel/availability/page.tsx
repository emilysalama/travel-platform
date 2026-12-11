
import type { Metadata } from "next";

import { PageHeader } from "@/components/common/page";
import { Card, CardContent } from "@/components/ui/card";
import { requireUser } from "@/lib/auth/session";
import { AvailabilityManager } from "@/components/hotel/availability-manager";

export const metadata: Metadata = {
  title: "Hotel room availability",
  robots: {
    index: false,
    follow: false,
  },
};

export default async function HotelAvailabilityPage() {
  const user = await requireUser({
    roles: ["hotel_moderator"],
  });

  if (!user.providerId || user.providerType !== "hotel") {
    return (
      <>
        <PageHeader
          title="Room availability"
          description="Manage room availability and blocked dates."
        />

        <Card>
          <CardContent className="py-6">
            <p className="font-medium">No hotel assigned</p>
            <p className="mt-2 text-sm text-muted-foreground">
              Please contact the platform administrator to assign
              a hotel to your moderator account.
            </p>
          </CardContent>
        </Card>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Room availability"
        description="Manage available and blocked dates, and view reservations for your assigned hotel."
      />

      <AvailabilityManager hotelId={user.providerId} />
    </>
  );
}
