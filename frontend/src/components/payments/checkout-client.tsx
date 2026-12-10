"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { loadStripe, type Stripe } from "@stripe/stripe-js";
import { Elements, PaymentElement, useElements, useStripe } from "@stripe/react-stripe-js";
import { useTheme } from "next-themes";
import { CreditCardIcon, LockIcon, RefreshCwIcon } from "lucide-react";
import { toast } from "sonner";
import { ErrorState, FormAlert } from "@/components/common/error-state";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Spinner } from "@/components/ui/spinner";
import { apiFetch } from "@/lib/api/client";
import { BookingStatusBadge } from "./booking-status-badge";
import { HoldCountdown } from "./hold-countdown";
import { formatMoney, PLATFORM_CURRENCY } from "./money";
import { PoliciesPanel } from "./policies-panel";
import type {
  BookingPoliciesResponse,
  BookingStatus,
  PaymentBookingType,
  PaymentDetailsResponse,
  PaymentIntentResponse,
} from "./types";

let cachedStripePromise: Promise<Stripe | null> | null = null;
function getStripePromise(): Promise<Stripe | null> | null {
  const key = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY;
  if (!key) return null;
  cachedStripePromise ??= loadStripe(key);
  return cachedStripePromise;
}

export interface CheckoutSummaryItem {
  label: string;
  detail?: string;
}

export interface CheckoutBookingSummary {
  bookingType: PaymentBookingType;
  bookingId: string;
  reference?: string;
  status: BookingStatus;
  expiresAt?: string;
  title: string;
  subtitle?: string;
  items: CheckoutSummaryItem[];
  breakdown: Array<{ label: string; amount: number }>;
  totalAmount: number;
  currency: string;
}

function StripePaymentForm({
  bookingType,
  bookingId,
  payment,
  holdExpired,
  onPaymentUpdated,
}: {
  bookingType: PaymentBookingType;
  bookingId: string;
  payment: PaymentIntentResponse;
  holdExpired: boolean;
  onPaymentUpdated: (next: PaymentIntentResponse) => void;
}) {
  const stripe = useStripe();
  const elements = useElements();
  const router = useRouter();

  const [elementReady, setElementReady] = useState(false);
  const [elementLoadError, setElementLoadError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [canRetry, setCanRetry] = useState(false);

  const pollUntilConfirmed = useCallback(async () => {
    setVerifying(true);
    for (let attempt = 0; attempt < 15; attempt++) {
      try {
        const statusRes = await apiFetch<PaymentDetailsResponse>(`/payments/${payment.id}`, {
          noRefresh: true,
        });
        if (statusRes.status === "succeeded") {
          toast.success("Payment confirmed!");
          router.push(
            `/checkout/success?type=${bookingType}&bookingId=${bookingId}&paymentId=${payment.id}`,
          );
          return;
        }
        if (statusRes.status === "failed" || statusRes.status === "canceled") {
          setVerifying(false);
          setCanRetry(true);
          setErrorMessage("Payment did not succeed. You can retry before the hold expires.");
          return;
        }
      } catch {
        // Keep polling briefly while webhook processes
      }
      await new Promise((r) => setTimeout(r, 1500));
    }

    router.push(
      `/checkout/success?type=${bookingType}&bookingId=${bookingId}&paymentId=${payment.id}`,
    );
  }, [bookingId, bookingType, payment.id, router]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (
      !stripe ||
      !elements ||
      !elementReady ||
      elementLoadError ||
      submitting ||
      holdExpired ||
      verifying
    ) {
      return;
    }

    setSubmitting(true);
    setErrorMessage(null);
    setCanRetry(false);

    const returnUrl = `${window.location.origin}/checkout/success?type=${bookingType}&bookingId=${bookingId}&paymentId=${payment.id}`;

    const result = await stripe.confirmPayment({
      elements,
      confirmParams: { return_url: returnUrl },
      redirect: "if_required",
    });

    if (result.error) {
      if (result.error.payment_intent?.status === "succeeded") {
        setSubmitting(false);
        await pollUntilConfirmed();
        return;
      }
      setSubmitting(false);
      setCanRetry(true);
      setErrorMessage(result.error.message ?? "Payment failed. Please check your card and retry.");
      return;
    }

    setSubmitting(false);
    await pollUntilConfirmed();
  }

  async function handleRetry() {
    if (retrying || holdExpired) return;
    setRetrying(true);
    setErrorMessage(null);
    setElementLoadError(null);
    try {
      const fresh = await apiFetch<PaymentIntentResponse>(`/payments/${payment.id}/retry`, {
        method: "POST",
        body: {},
      });
      onPaymentUpdated(fresh);
      setCanRetry(false);
      toast.info("Payment session refreshed. Please try again.");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not retry payment.";
      if (msg.toLowerCase().includes("already succeeded")) {
        await pollUntilConfirmed();
        return;
      }
      setErrorMessage(msg);
    } finally {
      setRetrying(false);
    }
  }

  if (verifying) {
    return (
      <div className="flex flex-col items-center gap-3 py-8 text-center">
        <Spinner className="size-6" />
        <p className="font-medium">Verifying payment with Stripe…</p>
        <p className="text-sm text-muted-foreground">
          Please wait a moment while we confirm your booking.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <PaymentElement
        onReady={() => {
          setElementReady(true);
          setElementLoadError(null);
        }}
        onLoadError={(event) => {
          setElementReady(false);
          setElementLoadError(
            event.error?.message ||
              "Could not load the payment form. Please check your Stripe keys or try again.",
          );
        }}
      />

      <FormAlert message={elementLoadError ?? errorMessage} />

      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="submit"
          className="w-full sm:w-auto"
          disabled={
            !stripe ||
            !elements ||
            !elementReady ||
            Boolean(elementLoadError) ||
            submitting ||
            holdExpired
          }
        >
          {submitting && <Spinner />}
          <LockIcon className="size-4" />
          Pay {formatMoney(payment.amount, payment.currency)}
        </Button>

        {(canRetry || Boolean(elementLoadError)) && !holdExpired && (
          <Button type="button" variant="outline" onClick={handleRetry} disabled={retrying}>
            {retrying ? <Spinner /> : <RefreshCwIcon className="size-4" />}
            Retry payment
          </Button>
        )}
      </div>

      <p className="text-xs text-muted-foreground">
        Payments are processed securely in Stripe test mode. Card details never reach our servers.
      </p>
    </form>
  );
}

export function CheckoutClient({
  summary,
  initialPolicies,
}: {
  summary: CheckoutBookingSummary;
  initialPolicies: BookingPoliciesResponse;
}) {
  const { resolvedTheme } = useTheme();
  const [policiesData, setPoliciesData] = useState<BookingPoliciesResponse>(initialPolicies);
  const [holdExpired, setHoldExpired] = useState(() => {
    if (summary.status === "Expired") return true;
    if (!summary.expiresAt) return false;
    return new Date(summary.expiresAt).getTime() <= Date.now();
  });
  const [payment, setPayment] = useState<PaymentIntentResponse | null>(null);
  const [intentError, setIntentError] = useState<string | null>(null);

  const stripePromise = useMemo(() => getStripePromise(), []);

  useEffect(() => {
    if (!policiesData.accepted || payment || holdExpired || intentError) return;
    let cancelled = false;
    apiFetch<PaymentIntentResponse>("/payments", {
      method: "POST",
      body: {
        bookingType: summary.bookingType,
        bookingId: summary.bookingId,
      },
    })
      .then((res) => {
        if (!cancelled) setPayment(res);
      })
      .catch((err) => {
        if (!cancelled) {
          setIntentError(
            err instanceof Error ? err.message : "Failed to initialize Stripe checkout.",
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [
    policiesData.accepted,
    payment,
    holdExpired,
    intentError,
    summary.bookingId,
    summary.bookingType,
  ]);

  const loadingIntent = Boolean(policiesData.accepted && !holdExpired && !payment && !intentError);

  function handlePoliciesAccepted(acceptedAt: string) {
    setPoliciesData((prev) => ({ ...prev, accepted: true, acceptedAt }));
    setIntentError(null);
  }

  const backSearchHref = summary.bookingType === "flight" ? "/flights" : "/hotels";
  const bookingsHref =
    summary.bookingType === "flight" ? "/bookings/flights" : "/bookings/hotels";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3">
        <div className="flex flex-wrap items-center gap-3">
          <BookingStatusBadge status={holdExpired ? "Expired" : summary.status} />
          {summary.reference && (
            <span className="text-sm text-muted-foreground">
              Ref:{" "}
              <span className="font-mono font-medium text-foreground">{summary.reference}</span>
            </span>
          )}
        </div>

        {summary.expiresAt && (
          <HoldCountdown
            expiresAt={summary.expiresAt}
            onExpire={() => setHoldExpired(true)}
          />
        )}
      </div>

      {holdExpired && (
        <Alert variant="destructive">
          <AlertTitle>Booking hold expired</AlertTitle>
          <AlertDescription className="space-y-3">
            <p>
              The 10-minute reservation hold has ended and your inventory has been released. Please
              start a new search to book again.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button asChild variant="outline" size="sm">
                <Link href={backSearchHref}>New {summary.bookingType} search</Link>
              </Button>
              <Button asChild variant="ghost" size="sm">
                <Link href={bookingsHref}>My bookings</Link>
              </Button>
            </div>
          </AlertDescription>
        </Alert>
      )}

      <div className="grid gap-6 lg:grid-cols-5">
        <div className="space-y-6 lg:col-span-3">
          <PoliciesPanel
            policiesData={policiesData}
            disabled={holdExpired}
            onAccepted={handlePoliciesAccepted}
          />

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <CreditCardIcon className="size-5 text-primary" />
                Payment Details
              </CardTitle>
              <CardDescription>
                Complete your payment in {PLATFORM_CURRENCY} before the hold timer runs out.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {!policiesData.accepted ? (
                <p className="text-sm text-muted-foreground">
                  Accept the provider policies above to unlock card payment.
                </p>
              ) : holdExpired ? (
                <p className="text-sm text-destructive">
                  Payment is disabled because the hold has expired.
                </p>
              ) : !stripePromise ? (
                <ErrorState
                  title="Stripe publishable key missing"
                  error={
                    new Error(
                      "NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY is not configured in frontend/.env.local.",
                    )
                  }
                />
              ) : loadingIntent ? (
                <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
                  <Spinner />
                  Preparing secure payment form…
                </div>
              ) : intentError ? (
                <ErrorState
                  error={new Error(intentError)}
                  onRetry={() => setIntentError(null)}
                />
              ) : payment?.clientSecret ? (
                <Elements
                  key={payment.clientSecret}
                  stripe={stripePromise}
                  options={{
                    clientSecret: payment.clientSecret,
                    appearance: {
                      theme: resolvedTheme === "dark" ? "night" : "stripe",
                    },
                  }}
                >
                  <StripePaymentForm
                    bookingType={summary.bookingType}
                    bookingId={summary.bookingId}
                    payment={payment}
                    holdExpired={holdExpired}
                    onPaymentUpdated={(next) => setPayment(next)}
                  />
                </Elements>
              ) : (
                <ErrorState
                  title="Could not load payment form"
                  onRetry={() => setIntentError(null)}
                />
              )}
            </CardContent>
          </Card>
        </div>

        <div className="lg:col-span-2">
          <Card className="sticky top-20">
            <CardHeader>
              <CardTitle>{summary.title}</CardTitle>
              {summary.subtitle && <CardDescription>{summary.subtitle}</CardDescription>}
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
              <div className="space-y-2">
                {summary.items.map((item, idx) => (
                  <div key={idx} className="rounded-lg border border-border bg-muted/30 p-3">
                    <p className="font-medium">{item.label}</p>
                    {item.detail && <p className="mt-0.5 text-muted-foreground">{item.detail}</p>}
                  </div>
                ))}
              </div>

              <Separator />

              <div className="space-y-2">
                {summary.breakdown.map((row, idx) => (
                  <div key={idx} className="flex justify-between gap-4">
                    <span className="text-muted-foreground">{row.label}</span>
                    <span>{formatMoney(row.amount, summary.currency)}</span>
                  </div>
                ))}
              </div>

              <Separator />

              <div className="flex items-baseline justify-between gap-4 text-base font-semibold">
                <span>Total ({summary.currency})</span>
                <span>{formatMoney(summary.totalAmount, summary.currency)}</span>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}