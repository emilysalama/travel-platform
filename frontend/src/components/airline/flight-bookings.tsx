// FLT-29 / ACC-11 bookings of one flight (Member 2, Halla). Rendered on the server from
// GET /api/flights/:id/bookings?page= (Confirmed and Cancelled bookings, 10 per page, plus the
// seats remaining in each cabin).
import { EmptyState } from "@/components/common/empty-state";
import { PaginationBar } from "@/components/common/pagination-bar";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ExportPassengersButton } from "./export-passengers-button";
import { BookingStatusBadge } from "@/components/payments/booking-status-badge";
import type { FlightBookingsPage } from "./flight-types";

interface Props {
  flightId: string;
  flightNumber: string;
  bookings: FlightBookingsPage;
}

export function FlightBookings({ flightId, flightNumber, bookings }: Props) {
  const { data, meta, remainingSeats } = bookings;
  return (
    <div className="space-y-6">
      {remainingSeats.length > 0 && (
        <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {remainingSeats.map((cabin) => (
            <div key={cabin.cabinClass} className="rounded-lg border border-border bg-card p-4">
              <dt className="text-sm text-muted-foreground">{cabin.cabinClass}</dt>
              <dd className="text-2xl font-semibold">
                {cabin.seatsRemaining} <span className="text-sm font-normal text-muted-foreground">seats left</span>
              </dd>
            </div>
          ))}
        </dl>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {meta.total} {meta.total === 1 ? "booking" : "bookings"} (confirmed and cancelled)
        </p>
        {meta.total > 0 && <ExportPassengersButton flightId={flightId} flightNumber={flightNumber} />}
      </div>

      {data.length === 0 ? (
        <EmptyState title="No bookings yet" description="Confirmed and cancelled bookings for this flight will appear here." />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Reference</TableHead>
              <TableHead>Passengers</TableHead>
              <TableHead>Cabin</TableHead>
              <TableHead className="text-right">Seats</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.map((booking) => (
              <TableRow key={booking.bookingReference}>
                <TableCell className="font-mono">{booking.bookingReference}</TableCell>
                <TableCell className="whitespace-normal">
                  {booking.passengers.map((p, i) => (
                    <span key={`${p.name}-${i}`} className="block">
                      {p.name}
                      {p.seatNumber && <span className="text-muted-foreground"> · seat {p.seatNumber}</span>}
                    </span>
                  ))}
                </TableCell>
                <TableCell>{booking.cabinClass}</TableCell>
                <TableCell className="text-right">{booking.seats}</TableCell>
                <TableCell>
                  <BookingStatusBadge status={booking.status} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      <PaginationBar page={meta.page} totalPages={meta.totalPages} />
    </div>
  );
}
