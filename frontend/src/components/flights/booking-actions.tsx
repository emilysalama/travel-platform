"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { DownloadIcon } from "lucide-react";

import { HoldCountdown } from "@/components/payments/hold-countdown";
import { RefundPreviewDialog } from "@/components/payments/refund-preview-dialog";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api/client";
import type { FlightBookingResponse } from "./types";

export function FlightBookingActions({
  booking,
  isBeforeDeparture,
  refundPercentage,
  refundAmount,
}: {
  booking: FlightBookingResponse;
  isBeforeDeparture: boolean;
  refundPercentage: number;
  refundAmount: number;
}) {
  const router = useRouter();

  async function handleCancel() {
    await apiFetch(`/flight-bookings/${booking.id}/cancel`, {
      method: "POST",
      body: {},
    });
    toast.success("Flight booking cancelled.");
    router.refresh();
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      {booking.status === "Pending Payment" && (
        <>
          <Button asChild>
            <Link href={`/checkout/flight/${booking.id}`}>Complete payment</Link>
          </Button>
          <HoldCountdown
            expiresAt={booking.expiresAt}
            onExpire={() => router.refresh()}
          />
        </>
      )}

      {booking.status === "Confirmed" && (
        <Button asChild variant="outline">
          <Link href={`/bookings/flights/${booking.id}/e-ticket`}>
            <DownloadIcon className="mr-2 size-4" />
            Download E-Ticket
          </Link>
        </Button>
      )}

      {booking.status === "Confirmed" && isBeforeDeparture && (
        <RefundPreviewDialog
          trigger={<Button variant="destructive">Cancel booking</Button>}
          bookingReference={booking.bookingReference}
          refundPercentage={refundPercentage}
          refundAmount={refundAmount}
          currency={booking.currency}
          onConfirm={handleCancel}
        />
      )}
    </div>
  );
}
