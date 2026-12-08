"use client";
// Cancel button for a Confirmed hotel reservation (HTL-21). Reuses Abdelrahman's RefundPreviewDialog:
// it loads the real refund from GET /hotel-bookings/{id}/refund-preview when it opens (refund shown before cancelling).
import { useCallback } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { RefundPreviewDialog, type RefundPreviewData } from "@/components/payments/refund-preview-dialog";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api";
import type { HotelCancelResponse, HotelRefundPreview } from "./reservation-types";

export function ReservationActions({ id, reference }: { id: string; reference?: string }) {
  const router = useRouter();

  const loadPreview = useCallback(async (): Promise<RefundPreviewData> => {
    const p = await apiFetch<HotelRefundPreview>(`/hotel-bookings/${id}/refund-preview`);
    return { refundPercentage: p.refundPercentage, refundAmount: p.refundAmount };
  }, [id]);

  async function handleCancel() {
    const res = await apiFetch<HotelCancelResponse>(`/hotel-bookings/${id}/cancel`, { method: "POST", body: {} });
    if (res.refundWarning) {
      toast.warning(`Reservation cancelled, but the refund could not be issued: ${res.refundWarning}`);
    } else {
      toast.success("Reservation cancelled.");
    }
    router.refresh();
  }

  return (
    <RefundPreviewDialog
      trigger={<Button variant="destructive">Cancel reservation</Button>}
      bookingReference={reference}
      loadPreview={loadPreview}
      onConfirm={handleCancel}
    />
  );
}