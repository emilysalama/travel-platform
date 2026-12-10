"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { loadStripe, type Stripe } from "@stripe/stripe-js";
import {
  Elements,
  PaymentElement,
  useElements,
  useStripe,
} from "@stripe/react-stripe-js";
import { useTheme } from "next-themes";
import { ArrowRightLeft, CreditCard, Search } from "lucide-react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { EmptyState } from "@/components/common/empty-state";
import { FormAlert } from "@/components/common/error-state";
import { airportTimeZone, formatAirportDateTime } from "@/components/flights/format";
import type { AirportOption, FlightBookingResponse } from "@/components/flights/types";
import { formatMoney } from "@/components/payments/money";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ApiError, apiFetch } from "@/lib/api";

let cachedStripePromise: Promise<Stripe | null> | null = null;
function getStripePromise(): Promise<Stripe | null> | null {
  const key = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY;
  if (!key) return null;
  cachedStripePromise ??= loadStripe(key);
  return cachedStripePromise;
}

interface FlightChangeOption {
  flightId: string;
  flightNumber: string;
  airlineName: string;
  departureAirport: string;
  arrivalAirport: string;
  departureTime: string;
  arrivalTime: string;
  cabinClass: string;
  seatPrice: number;
  availableSeats: number;
  oldSegmentFare: number;
  newSegmentFare: number;
  fareDifference: number;
  currency: string;
}

interface ChangeOptionsResponse {
  bookingId: string;
  segmentIndex: number;
  currency: string;
  options: FlightChangeOption[];
}

interface ChangeFlightResponse {
  paymentRequired: boolean;
  fareDifference: number;
  currency: string;
  paymentIntentId?: string;
  clientSecret?: string | null;
  refundAmount?: number;
  refundStatus?: string;
}

function FareDifferencePaymentForm({
  bookingId,
  option,
  segmentIndex,
  paymentIntentId,
  onCompleted,
  onCancel,
}: {
  bookingId: string;
  option: FlightChangeOption;
  segmentIndex: number;
  paymentIntentId: string;
  onCompleted: () => void;
  onCancel: () => void;
}) {
  const stripe = useStripe();
  const elements = useElements();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handlePay(e: React.FormEvent) {
    e.preventDefault();
    if (!stripe || !elements || submitting) return;
    setSubmitting(true);
    setError(null);

    try {
      const result = await stripe.confirmPayment({
        elements,
        redirect: "if_required",
      });

      if (result.error) {
        setError(result.error.message ?? "Payment failed. Please try another card.");
        setSubmitting(false);
        return;
      }

      if (result.paymentIntent?.status !== "succeeded") {
        setError("Payment did not complete. Please try again.");
        setSubmitting(false);
        return;
      }

      await apiFetch<ChangeFlightResponse>(
        `/flight-bookings/${bookingId}/change-flight`,
        {
          method: "PATCH",
          body: {
            newFlightId: option.flightId,
            segmentIndex,
            paymentIntentId,
          },
        },
      );

      toast.success(
        `Flight changed to ${option.flightNumber}. Fare difference paid.`,
      );
      onCompleted();
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Could not complete flight change after payment.",
      );
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handlePay} className="space-y-4 rounded-lg border bg-muted/20 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-medium">
            Pay fare difference for {option.airlineName} {option.flightNumber}
          </p>
          <p className="text-xs text-muted-foreground">
            Amount due: {formatMoney(option.fareDifference, option.currency)}
          </p>
        </div>
        <Button type="button" variant="ghost" size="sm" onClick={onCancel} disabled={submitting}>
          Cancel
        </Button>
      </div>

      <PaymentElement />
      <FormAlert message={error} />

      <Button type="submit" disabled={!stripe || submitting} className="w-full sm:w-auto">
        <CreditCard className="mr-2 h-4 w-4" />
        {submitting
          ? "Processing payment…"
          : `Pay ${formatMoney(option.fareDifference, option.currency)} & confirm change`}
      </Button>
    </form>
  );
}

export function ChangeFlightPanel({
  booking,
  airports,
}: {
  booking: FlightBookingResponse;
  airports: AirportOption[];
}) {
  const router = useRouter();
  const { resolvedTheme } = useTheme();
  const stripePromise = getStripePromise();

  const [segmentIndex, setSegmentIndex] = useState<number>(0);
  const [dateFilter, setDateFilter] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [options, setOptions] = useState<FlightChangeOption[]>([]);
  const [error, setError] = useState<string | null>(null);

  const [confirmOption, setConfirmOption] = useState<FlightChangeOption | null>(null);
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [pendingPayment, setPendingPayment] = useState<{
    option: FlightChangeOption;
    paymentIntentId: string;
    clientSecret: string;
  } | null>(null);

  async function loadOptions(nextSegmentIndex = segmentIndex) {
    setLoading(true);
    setError(null);
    setPendingPayment(null);
    try {
      const params = new URLSearchParams();
      params.set("segmentIndex", String(nextSegmentIndex));
      if (dateFilter.trim()) params.set("date", dateFilter.trim());
      const res = await apiFetch<ChangeOptionsResponse>(
        `/flight-bookings/${booking.id}/change-options?${params.toString()}`,
      );
      setOptions(res.options ?? []);
      setSearched(true);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Could not load alternative flights.",
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleSelectOption(option: FlightChangeOption) {
    if (option.fareDifference <= 0) {
      setConfirmOption(option);
      return;
    }

    if (!stripePromise) {
      setError(
        "Stripe publishable key (NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY) is not configured.",
      );
      return;
    }

    setSubmittingId(option.flightId);
    setError(null);
    try {
      const res = await apiFetch<ChangeFlightResponse>(
        `/flight-bookings/${booking.id}/change-flight`,
        {
          method: "PATCH",
          body: {
            newFlightId: option.flightId,
            segmentIndex,
          },
        },
      );

      if (res.paymentRequired && res.clientSecret && res.paymentIntentId) {
        setPendingPayment({
          option,
          paymentIntentId: res.paymentIntentId,
          clientSecret: res.clientSecret,
        });
      }
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Could not start fare-difference payment.",
      );
    } finally {
      setSubmittingId(null);
    }
  }

  async function confirmNoExtraChargeChange() {
    if (!confirmOption) return;
    setSubmittingId(confirmOption.flightId);
    setError(null);
    try {
      const res = await apiFetch<ChangeFlightResponse>(
        `/flight-bookings/${booking.id}/change-flight`,
        {
          method: "PATCH",
          body: {
            newFlightId: confirmOption.flightId,
            segmentIndex,
          },
        },
      );
      const refundNote =
        res.refundAmount && res.refundAmount > 0
          ? ` Refund of ${formatMoney(res.refundAmount, booking.currency)} initiated.`
          : "";
      toast.success(
        `Flight changed to ${confirmOption.flightNumber}.${refundNote}`,
      );
      setConfirmOption(null);
      setSearched(false);
      setOptions([]);
      router.refresh();
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Could not change flight.",
      );
    } finally {
      setSubmittingId(null);
    }
  }

  const activeSegment = booking.segments[segmentIndex] ?? booking.segments[0];

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <ArrowRightLeft className="h-5 w-5" />
          Change Flight
        </CardTitle>
        <CardDescription>
          Switch to another available flight on {activeSegment.departureAirport} →{" "}
          {activeSegment.arrivalAirport} ({activeSegment.cabinClass}). Any higher fare is charged via
          Stripe; any lower fare is refunded to your original payment. Previously selected seats are
          cleared on change.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-end gap-3">
          {booking.isRoundTrip && booking.segments.length > 1 && (
            <div className="flex gap-2">
              <Button
                type="button"
                size="sm"
                variant={segmentIndex === 0 ? "default" : "outline"}
                onClick={() => {
                  setSegmentIndex(0);
                  setSearched(false);
                  setOptions([]);
                  setPendingPayment(null);
                }}
              >
                Outbound ({booking.segments[0].flightNumber})
              </Button>
              <Button
                type="button"
                size="sm"
                variant={segmentIndex === 1 ? "default" : "outline"}
                onClick={() => {
                  setSegmentIndex(1);
                  setSearched(false);
                  setOptions([]);
                  setPendingPayment(null);
                }}
              >
                Return ({booking.segments[1].flightNumber})
              </Button>
            </div>
          )}

          <div className="space-y-1">
            <Label htmlFor="change-flight-date">Filter by date (optional)</Label>
            <Input
              id="change-flight-date"
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="w-44"
            />
          </div>

          <Button
            type="button"
            variant="outline"
            onClick={() => void loadOptions(segmentIndex)}
            disabled={loading}
          >
            <Search className="mr-2 h-4 w-4" />
            {loading ? "Searching…" : "Find alternative flights"}
          </Button>
        </div>

        <FormAlert message={error} />

        {pendingPayment && stripePromise && (
          <Elements
            stripe={stripePromise}
            options={{
              clientSecret: pendingPayment.clientSecret,
              appearance: {
                theme: resolvedTheme === "dark" ? "night" : "stripe",
              },
            }}
          >
            <FareDifferencePaymentForm
              bookingId={booking.id}
              option={pendingPayment.option}
              segmentIndex={segmentIndex}
              paymentIntentId={pendingPayment.paymentIntentId}
              onCancel={() => setPendingPayment(null)}
              onCompleted={() => {
                setPendingPayment(null);
                setSearched(false);
                setOptions([]);
                router.refresh();
              }}
            />
          </Elements>
        )}

        {searched && options.length === 0 && !loading && (
          <EmptyState
            title="No alternative flights found"
            description="No other scheduled flights on this route have enough seats for your party. Try clearing or changing the date filter."
          />
        )}

        {options.length > 0 && (
          <div className="space-y-2">
            {options.map((opt) => {
              const diffLabel =
                opt.fareDifference > 0
                  ? `+${formatMoney(opt.fareDifference, opt.currency)} to pay`
                  : opt.fareDifference < 0
                    ? `${formatMoney(Math.abs(opt.fareDifference), opt.currency)} refund`
                    : "No extra charge";
              const diffVariant =
                opt.fareDifference > 0
                  ? "default"
                  : opt.fareDifference < 0
                    ? "secondary"
                    : "outline";

              return (
                <div
                  key={opt.flightId}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3 text-sm"
                >
                  <div className="space-y-0.5">
                    <p className="font-semibold">
                      {opt.airlineName} {opt.flightNumber} · {opt.cabinClass}
                    </p>
                    <p className="text-muted-foreground">
                      {formatAirportDateTime(
                        opt.departureTime,
                        airportTimeZone(airports, opt.departureAirport),
                      )}{" "}
                      →{" "}
                      {formatAirportDateTime(
                        opt.arrivalTime,
                        airportTimeZone(airports, opt.arrivalAirport),
                      )}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {opt.availableSeats} seats left · New segment fare{" "}
                      {formatMoney(opt.newSegmentFare, opt.currency)}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={diffVariant}>{diffLabel}</Badge>
                    <Button
                      type="button"
                      size="sm"
                      disabled={submittingId !== null}
                      onClick={() => void handleSelectOption(opt)}
                    >
                      {submittingId === opt.flightId
                        ? "Preparing…"
                        : opt.fareDifference > 0
                          ? "Pay & switch"
                          : "Switch flight"}
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <ConfirmDialog
          open={confirmOption !== null}
          onOpenChange={(open) => {
            if (!open) setConfirmOption(null);
          }}
          title="Confirm flight change"
          description={
            confirmOption
              ? confirmOption.fareDifference < 0
                ? `Switch to ${confirmOption.airlineName} ${confirmOption.flightNumber}? A partial refund of ${formatMoney(Math.abs(confirmOption.fareDifference), confirmOption.currency)} will be issued to your original payment method.`
                : `Switch to ${confirmOption.airlineName} ${confirmOption.flightNumber} at no extra cost?`
              : ""
          }
          confirmLabel="Confirm change"
          onConfirm={confirmNoExtraChargeChange}
        />
      </CardContent>
    </Card>
  );
}
