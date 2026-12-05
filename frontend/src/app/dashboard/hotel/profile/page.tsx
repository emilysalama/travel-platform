
import type { Metadata } from "next";

import { PageHeader } from "@/components/common/page";
import { Card, CardContent } from "@/components/ui/card";
import { requireUser } from "@/lib/auth/session";
import { serverFetch } from "@/lib/api/server";
import { HotelProfileForm } from "@/components/hotel/profile-form";

import type { HotelProfile } from "@/components/hotel/profile-form";

export const metadata: Metadata = {
  title: "Hotel profile",
};

interface HotelDetailsResponse {
  hotel: HotelProfile;
  rooms: unknown[];
  policies: unknown | null;
}

export default async function HotelProfilePage() {
  const user = await requireUser({
    roles: ["hotel_moderator"],
  });

  const hotelId = user.providerId;

  if (!hotelId || user.providerType !== "hotel") {
    return (
      <>
        <PageHeader
          title="Hotel profile"
          description="Manage your hotel's information."
        />
        <Card>
          <CardContent className="py-6">
            <p className="font-medium">No hotel assigned</p>
            <p className="mt-2 text-sm text-muted-foreground">
              Contact the administrator to assign a hotel
              to your moderator account.
            </p>
          </CardContent>
        </Card>
      </>
    );
  }

  let hotel: HotelProfile;

  try {
    const response = await serverFetch<HotelDetailsResponse>(
      `/hotels/${hotelId}`,
    );

    hotel = response.hotel;

    if (!hotel) {
      throw new Error("Hotel not found");
    }
  } catch {
    return (
      <>
        <PageHeader
          title="Hotel profile"
          description="Manage your hotel's information."
        />
        <Card>
          <CardContent className="py-6">
            <p className="font-medium text-destructive">
              Unable to load hotel information
            </p>
            <p className="mt-2 text-sm text-muted-foreground">
              Check that the backend is running and refresh
              this page.
            </p>
          </CardContent>
        </Card>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Hotel profile"
        description="Update your hotel's information, classification and amenities."
      />

      <HotelProfileForm hotelId={hotelId} hotel={hotel} />
    </>
  );
}
