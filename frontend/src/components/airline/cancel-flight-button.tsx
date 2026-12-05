"use client";
// FLT-06 cancel a Scheduled flight (Member 2, Halla). PATCH /api/flights/:id/cancel, after a
// ConfirmDialog (GEN-03) that says what cancelling does. ConfirmDialog shows a thrown error as a toast.
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api";
import type { CancelFlightResult } from "./flight-types";

export function CancelFlightButton({ flightId, flightNumber }: { flightId: string; flightNumber: string }) {
  const router = useRouter();

  async function cancel() {
    const result = await apiFetch<CancelFlightResult>(`/flights/${flightId}/cancel`, { method: "PATCH" });
    if (result.alreadyCancelled) {
      toast.info(`Flight ${flightNumber} was already cancelled.`);
    } else {
      const bookings = `${result.cancelledBookings} ${result.cancelledBookings === 1 ? "booking" : "bookings"} cancelled`;
      if (result.failedRefunds > 0) {
        toast.warning(`Flight ${flightNumber} cancelled (${bookings}). ${result.failedRefunds} refund(s) failed and need follow-up.`);
      } else {
        toast.success(`Flight ${flightNumber} cancelled (${bookings}).`);
      }
    }
    router.refresh();
  }

  return (
    <ConfirmDialog
      trigger={<Button variant="destructive">Cancel flight</Button>}
      title={`Cancel flight ${flightNumber}?`}
      description={
        <span className="block space-y-2">
          <span className="block">This cannot be undone. When you cancel:</span>
          <span className="block">• the flight becomes Cancelled and no longer appears in search;</span>
          <span className="block">• every Confirmed booking is cancelled with a 100% refund;</span>
          <span className="block">• seats held for unpaid bookings are released;</span>
          <span className="block">• all affected passengers are notified.</span>
        </span>
      }
      confirmLabel="Cancel flight"
      cancelLabel="Keep flight"
      destructive
      onConfirm={cancel}
    />
  );
}
