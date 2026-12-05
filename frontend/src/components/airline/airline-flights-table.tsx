// FLT-03 / FLT-30 / GEN-06 the airline's flights (Member 2, Halla). Server component.
// Times are shown in each airport's own time zone with its UTC offset. Edit is only offered for
// Scheduled flights; cancelling is on the flight's page (behind a confirmation).
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatAirportDateTime } from "./airport-time";
import { FlightStatusBadge } from "./flight-status-badge";
import type { AirlineFlightListItem } from "./flight-types";
import type { Airport } from "./reference-types";

interface Props {
  flights: AirlineFlightListItem[];
  airports: Map<string, Airport>;
}

/** Local time with offset when the airport's zone is known, else the backend's local text. */
function localTime(utc: string, fallback: string, airport: Airport | undefined) {
  return airport ? formatAirportDateTime(utc, airport.timeZone) : fallback;
}

function seatsLeft(flight: AirlineFlightListItem): string {
  if (flight.cabins.length === 0) return "No cabins yet";
  const available = flight.cabins.reduce((sum, c) => sum + c.availableSeats, 0);
  const total = flight.cabins.reduce((sum, c) => sum + c.totalSeats, 0);
  return `${available} / ${total}`;
}

export function AirlineFlightsTable({ flights, airports }: Props) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Flight</TableHead>
          <TableHead>Route</TableHead>
          <TableHead>Departs (local)</TableHead>
          <TableHead>Arrives (local)</TableHead>
          <TableHead className="text-right">Seats left</TableHead>
          <TableHead>Status</TableHead>
          <TableHead className="text-right">
            <span className="sr-only">Actions</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {flights.map((flight) => {
          const href = `/dashboard/airline/flights/${flight.id}`;
          return (
            <TableRow key={flight.id}>
              <TableCell className="font-medium">{flight.flightNumber}</TableCell>
              <TableCell>
                <span title={`${flight.departureAirportName} → ${flight.arrivalAirportName}`}>
                  {flight.departureAirport} → {flight.arrivalAirport}
                </span>
                <span className="block text-xs text-muted-foreground">{flight.duration}</span>
              </TableCell>
              <TableCell>
                {localTime(flight.departureTimeUtc, flight.departureTimeLocal, airports.get(flight.departureAirport))}
              </TableCell>
              <TableCell>
                {localTime(flight.arrivalTimeUtc, flight.arrivalTimeLocal, airports.get(flight.arrivalAirport))}
              </TableCell>
              <TableCell className="text-right">{seatsLeft(flight)}</TableCell>
              <TableCell>
                <FlightStatusBadge status={flight.status} />
              </TableCell>
              <TableCell className="text-right">
                <div className="flex justify-end gap-2">
                  {flight.status === "Scheduled" && (
                    <Link href={`${href}?tab=schedule`} className={buttonVariants({ variant: "outline", size: "sm" })}>
                      Edit
                    </Link>
                  )}
                  <Link href={href} className={buttonVariants({ variant: "outline", size: "sm" })}>
                    Manage
                  </Link>
                </div>
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
