// Shown while flight bookings load. Lives below the /bookings guard layout.
import { PageLoading } from "@/components/common/loading";

export default function FlightBookingsLoading() {
  return <PageLoading label="Loading your flight bookings…" />;
}
