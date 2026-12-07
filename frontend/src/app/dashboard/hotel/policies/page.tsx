
import type { Metadata } from "next";

import { PageHeader } from "@/components/common/page";
import { Card, CardContent } from "@/components/ui/card";
import { requireUser } from "@/lib/auth/session";
import { serverFetch } from "@/lib/api/server";
import {
  HotelPoliciesForm,
  type HotelPolicy,
} from "@/components/hotel/policies-form";

export const metadata: Metadata = {
  title: "Hotel policies",
  robots: {
    index: false,
    follow: false,
  },
};

interface HotelDetailsResponse {
  hotel: {
    _id: string;
    name: string;
  };
  rooms: unknown[];
  policies: HotelPolicy | null;
}

export default async function HotelPoliciesPage() {
  const user = await requireUser({
    roles: ["hotel_moderator"],
  });

  const hotelId = user.providerId;

  if (!hotelId || user.providerType !== "hotel") {
    return (
      <>
        <PageHeader
          title="Hotel policies"
          description="Manage check-in, check-out and cancellation policies."
        />

        <Card>
          <CardContent className="py-6">
            <p className="font-medium">No hotel assigned</p>
            <p className="mt-2 text-sm text-muted-foreground">
              Contact the platform administrator to assign
              a hotel to your moderator account.
            </p>
          </CardContent>
        </Card>
      </>
    );
  }

  let details: HotelDetailsResponse;

  try {
    details = await serverFetch<HotelDetailsResponse>(
      `/hotels/${hotelId}`,
    );
  } catch {
    return (
      <>
        <PageHeader
          title="Hotel policies"
          description="Manage your hotel's policies."
        />

        <Card>
          <CardContent className="py-6">
            <p className="font-medium text-destructive">
              Unable to load hotel information
            </p>
            <p className="mt-2 text-sm text-muted-foreground">
              Check that the backend is running and
              your assigned hotel exists, then refresh.
            </p>
          </CardContent>
        </Card>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Hotel policies"
        description={`Manage check-in, check-out and cancellation policies for ${details.hotel.name}.`}
      />

      <HotelPoliciesForm
        hotelId={hotelId}
        initialPolicy={details.policies}
      />
    </>
  );
}
