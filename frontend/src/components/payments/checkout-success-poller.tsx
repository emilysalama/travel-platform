"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { apiFetch } from "@/lib/api/client";
import type { PaymentBookingType, PaymentDetailsResponse } from "./types";

export function CheckoutSuccessPoller({
  bookingType,
  bookingId,
  paymentId,
}: {
  bookingType: PaymentBookingType;
  bookingId: string;
  paymentId?: string;
}) {
  const router = useRouter();
  const [timedOut, setTimedOut] = useState(false);

  useEffect(() => {
    let active = true;

    async function poll() {
      for (let i = 0; i < 15; i++) {
        if (!active) return;
        try {
          if (paymentId) {
            const payment = await apiFetch<PaymentDetailsResponse>(`/payments/${paymentId}`, {
              noRefresh: true,
            });
            if (payment.status === "succeeded") {
              router.refresh();
              return;
            }
          } else {
            const path =
              bookingType === "flight"
                ? `/flight-bookings/${bookingId}`
                : `/hotel-bookings/${bookingId}`;
            const booking = await apiFetch<{ status: string }>(path, { noRefresh: true });
            if (booking.status === "Confirmed") {
              router.refresh();
              return;
            }
          }
        } catch {
          // keep polling briefly
        }
        await new Promise((r) => setTimeout(r, 1500));
      }
      if (active) setTimedOut(true);
    }

    void poll();
    return () => {
      active = false;
    };
  }, [bookingId, bookingType, paymentId, router]);

  if (timedOut) {
    return (
      <Alert>
        <AlertTitle>Payment verification is taking longer than expected</AlertTitle>
        <AlertDescription className="space-y-3">
          <p>
            If your card was charged, your booking will update automatically once Stripe&apos;s
            webhook arrives. You can refresh this page or return to checkout.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => router.refresh()}>
              Refresh status
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href={`/checkout/${bookingType}/${bookingId}`}>Back to checkout</Link>
            </Button>
          </div>
        </AlertDescription>
      </Alert>
    );
  }

  return (
    <div className="flex items-center gap-3 rounded-xl border border-border bg-card p-6">
      <Spinner className="size-5" />
      <div>
        <p className="font-medium">Confirming your booking…</p>
        <p className="text-sm text-muted-foreground">
          Waiting for Stripe webhook verification.
        </p>
      </div>
    </div>
  );
}
