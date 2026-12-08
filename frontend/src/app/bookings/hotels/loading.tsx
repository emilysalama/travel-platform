// Shown while hotel reservations load. Lives below the /bookings guard layout.
import { PageLoading } from "@/components/common/loading";

export default function HotelBookingsLoading() {
  return <PageLoading label="Loading your hotel reservations…" />;
}