
import type { Metadata } from "next";
import Link from "next/link";

import { PageHeader } from "@/components/common/page";
import { SectionOverview } from "@/components/common/section-overview";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

import { HOTEL_NAV } from "@/config/nav";
import { requireUser } from "@/lib/auth/session";
import { serverFetch } from "@/lib/api/server";

export const metadata: Metadata = {
  title: "Hotel dashboard",
};

interface Hotel {
  _id?: string;
  name: string;
  address: string;
  city: string;
  country: string;
  description?: string;
  photos?: string[];
  starClass: number;
  amenities?: string[];
  isActive: boolean;
}

// GET /api/hotels/:id returns an object containing
// hotel details, active rooms, and hotel policies.
interface HotelDetailsResponse {
  hotel: Hotel;
  rooms: unknown[];
  policies: unknown | null;
}

export default async function Page() {
  // Only hotel moderators can access this dashboard.
  const user = await requireUser({
    roles: ["hotel_moderator"],
  });

  // The hotel moderator is assigned to one hotel.
  const hotelId = user.providerId;

  // Handle moderators without an assigned hotel.
  if (!hotelId || user.providerType !== "hotel") {
    return (
      <>
        <PageHeader
          title="Hotel dashboard"
          description="Manage your assigned hotel."
        />

        <Card>
          <CardContent className="py-6">
            <p className="font-medium">
              No hotel assigned
            </p>

            <p className="mt-2 text-sm text-muted-foreground">
              Your account is not currently assigned to a hotel.
              Please contact the platform administrator.
            </p>
          </CardContent>
        </Card>
      </>
    );
  }

  let hotel: Hotel | null = null;
  let loadError = false;

  try {
    // The backend returns { hotel, rooms, policies }.
    // Extract the nested hotel object.
    const response = await serverFetch<HotelDetailsResponse>(
      `/hotels/${hotelId}`,
    );

    hotel = response.hotel;
  } catch {
    loadError = true;
  }

  // Handle unavailable or invalid hotel data.
  if (loadError || !hotel) {
    return (
      <>
        <PageHeader
          title="Hotel dashboard"
          description="Manage your hotel, rooms and reservations."
        />

        <Card>
          <CardContent className="py-6">
            <p className="font-medium text-destructive">
              Unable to load hotel information
            </p>

            <p className="mt-2 text-sm text-muted-foreground">
              Check that the backend is running and your assigned
              hotel exists, then refresh this page.
            </p>
          </CardContent>
        </Card>
      </>
    );
  }

  const starRating = Math.max(
    0,
    Math.min(5, hotel.starClass ?? 0),
  );

  return (
    <>
      <PageHeader
        title="Hotel dashboard"
        description={`Welcome back, ${user.name}. Manage your hotel from one place.`}
      />

      {/* Hotel overview cards */}
      <div className="grid gap-4 md:grid-cols-2">
        {/* Hotel information */}
        <Card>
          <CardHeader>
            <CardTitle>Hotel information</CardTitle>
          </CardHeader>

          <CardContent className="space-y-3">
            <div>
              <p className="text-xl font-semibold">
                {hotel.name}
              </p>

              <p className="text-sm text-muted-foreground">
                {hotel.address}, {hotel.city}, {hotel.country}
              </p>
            </div>

            {/* Hotel star classification */}
            <p
              className="text-sm"
              aria-label={`${starRating} out of 5 stars`}
            >
              {"★".repeat(starRating)}
              {"☆".repeat(5 - starRating)}
            </p>

            {/* Hotel description */}
            <p className="text-sm text-muted-foreground">
              {hotel.description?.trim() ||
                "No description added yet."}
            </p>

            {/* Profile management link */}
            <Button asChild>
              <Link href="/dashboard/hotel/profile">
                Manage hotel profile
              </Link>
            </Button>
          </CardContent>
        </Card>

        {/* Hotel status */}
        <Card>
          <CardHeader>
            <CardTitle>Hotel status</CardTitle>
          </CardHeader>

          <CardContent className="space-y-4">
            {/* Provider activation status */}
            <div className="flex items-center gap-2">
              <span className="text-sm">
                Provider status:
              </span>

              <Badge
                variant={
                  hotel.isActive
                    ? "default"
                    : "destructive"
                }
              >
                {hotel.isActive ? "Active" : "Inactive"}
              </Badge>
            </div>

            {/* Hotel amenities */}
            <div>
              <p className="text-sm font-medium">
                Amenities
              </p>

              <div className="mt-2 flex flex-wrap gap-2">
                {hotel.amenities?.length ? (
                  hotel.amenities.map((amenity) => (
                    <Badge
                      key={amenity}
                      variant="secondary"
                    >
                      {amenity}
                    </Badge>
                  ))
                ) : (
                  <p className="text-sm text-muted-foreground">
                    No amenities added yet.
                  </p>
                )}
              </div>
            </div>

            {/* Uploaded hotel photos */}
            <div>
              <p className="text-sm text-muted-foreground">
                Photos uploaded: {hotel.photos?.length ?? 0} / 5
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Hotel management navigation */}
      <div className="mt-8">
        <h2 className="mb-4 text-lg font-semibold">
          Hotel management
        </h2>

        <SectionOverview items={HOTEL_NAV} />
      </div>
    </>
  );
}
