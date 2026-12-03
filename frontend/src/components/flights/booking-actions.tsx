"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { DownloadIcon } from "lucide-react";

import { ConfirmDialog } from "@/components/common/confirm-dialog";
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
    <div className="flex flex-wrap gap-3">
      {booking.status === "Pending Payment" && (
        <Button asChild>
          <Link href={`/checkout/flight/${booking.id}`}>Complete payment</Link>
        </Button>
      )}

      {booking.status === "Confirmed" && (
        <Button asChild variant="outline">
          <a
            href={`/api/flight-bookings/${booking.id}/e-ticket`}
            target="_blank"
            rel="noopener noreferrer"
          >
            <DownloadIcon className="mr-2 size-4" />
            Download E-Ticket
          </a>
        </Button>
      )}

      {booking.status === "Confirmed" && isBeforeDeparture && (
        <ConfirmDialog
          trigger={<Button variant="destructive">Cancel booking</Button>}
          title={`Cancel booking ${booking.bookingReference}?`}
          description={`Based on the airline's cancellation policy, you will receive a ${refundPercentage}% refund (${booking.currency} ${refundAmount.toFixed(2)}). This action cannot be undone.`}
          confirmLabel="Confirm cancellation"
          destructive
          onConfirm={handleCancel}
        />
      )}
    </div>
  );
}
