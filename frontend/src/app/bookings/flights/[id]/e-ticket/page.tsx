import type { Metadata } from "next";
import { Download } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";

import { ErrorState } from "@/components/common/error-state";
import { PageContainer, PageHeader } from "@/components/common/page";
import { ETicketPrintButton } from "@/components/flights/e-ticket-print-button";
import {
  airportTimeZone,
  formatAirportDateTime,
} from "@/components/flights/format";
import type {
  AirportOption,
  FlightETicketResponse,
} from "@/components/flights/types";
import { BookingStatusBadge } from "@/components/payments/booking-status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { publicFetch, serverFetch } from "@/lib/api/server";
import { ApiError } from "@/lib/api/shared";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "E-Ticket",
};

const issueDateFormatter = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "UTC",
});

export default async function FlightETicketPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  let ticket: FlightETicketResponse | null = null;
  let loadError: unknown = null;

  try {
    ticket = await serverFetch<FlightETicketResponse>(
      `/flight-bookings/${id}/e-ticket`,
    );
  } catch (err) {
    if (err instanceof ApiError && (err.status === 404 || err.status === 400)) {
      notFound();
    }
    loadError = err;
  }

  if (loadError) {
    return (
      <PageContainer>
        <PageHeader title="E-Ticket" />
        <ErrorState title="Could not load the e-ticket" error={loadError} />
      </PageContainer>
    );
  }

  if (!ticket) notFound();

  // Airport time zones are used to show local flight times (GEN-06).
  let airports: AirportOption[] = [];
  try {
    airports = await publicFetch<AirportOption[]>("/airports", {
      revalidate: 3600,
    });
  } catch {
    // Non-fatal: times fall back to UTC if reference data is unavailable.
  }

  return (
    <PageContainer className="space-y-6 print:py-0">
      <PageHeader
        title={`E-Ticket ${ticket.ticketNumber}`}
        description={`Booking reference ${ticket.bookingReference}`}
        actions={
          <>
            <Button asChild className="print:hidden">
              {/* FLT-23: the PDF file comes from the backend (attachment download). */}
              <a href={`/api/flight-bookings/${id}/e-ticket/pdf`} download>
                <Download className="mr-2 size-4" aria-hidden />
                Download PDF
              </a>
            </Button>
            <ETicketPrintButton />
            <Button asChild variant="outline" className="print:hidden">
              <Link href={`/bookings/flights/${id}`}>
                Back to booking
              </Link>
            </Button>
          </>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle className="flex flex-wrap items-center gap-2">
            Electronic Ticket
            <BookingStatusBadge status={ticket.status} />
          </CardTitle>
          <CardDescription>
            Present this e-ticket with a valid passport or national ID at check-in.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 text-sm">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <p className="text-xs font-medium uppercase text-muted-foreground">
                Passengers
              </p>
              <p className="mt-1">{ticket.issuedTo.join(", ")}</p>
            </div>
            <div>
              <p className="text-xs font-medium uppercase text-muted-foreground">
                Issued
              </p>
              <p className="mt-1">
                {issueDateFormatter.format(new Date(ticket.issueDate))} UTC
              </p>
            </div>
            <div>
              <p className="text-xs font-medium uppercase text-muted-foreground">
                Ticket number
              </p>
              <p className="mt-1 font-mono">{ticket.ticketNumber}</p>
            </div>
            <div>
              <p className="text-xs font-medium uppercase text-muted-foreground">
                Booking reference
              </p>
              <p className="mt-1 font-mono">{ticket.bookingReference}</p>
            </div>
          </div>

          <Separator />

          <div className="space-y-3">
            {ticket.flights.map((segment, index) => (
              <div
                key={`${segment.flightId}-${index}`}
                className="rounded-lg border p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-semibold">
                    {segment.airlineName} {segment.flightNumber}
                  </p>
                  <Badge variant="outline">{segment.cabinClass}</Badge>
                </div>

                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <div>
                    <p className="text-xs font-medium uppercase text-muted-foreground">
                      Departure
                    </p>
                    <p className="mt-1 font-medium">{segment.departureAirport}</p>
                    <p>
                      {formatAirportDateTime(
                        segment.departureTime,
                        airportTimeZone(airports, segment.departureAirport),
                      )}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-medium uppercase text-muted-foreground">
                      Arrival
                    </p>
                    <p className="mt-1 font-medium">{segment.arrivalAirport}</p>
                    <p>
                      {formatAirportDateTime(
                        segment.arrivalTime,
                        airportTimeZone(airports, segment.arrivalAirport),
                      )}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <p className="text-xs text-muted-foreground print:hidden">
            Use <strong>Download PDF</strong> for the ticket file, or{" "}
            <strong>Print</strong> to print this page.
          </p>
        </CardContent>
      </Card>
    </PageContainer>
  );
}
