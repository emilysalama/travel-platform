"use client";

import { useState } from "react";
import { CheckCircle2Icon, ShieldCheckIcon } from "lucide-react";
import { FormAlert } from "@/components/common/error-state";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Spinner } from "@/components/ui/spinner";
import { apiFetch } from "@/lib/api/client";
import { formatMoney, PLATFORM_CURRENCY } from "./money";
import type { AcceptPoliciesResponse, BookingPoliciesResponse } from "./types";

const ACCEPTED_AT_FORMAT = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "UTC",
});

function formatAcceptedAt(iso: string): string {
  return ACCEPTED_AT_FORMAT.format(new Date(iso)) + " UTC";
}

interface PoliciesPanelProps {
  policiesData: BookingPoliciesResponse;
  disabled?: boolean;
  onAccepted: (acceptedAt: string) => void;
}

export function PoliciesPanel({ policiesData, disabled, onAccepted }: PoliciesPanelProps) {
  const [checked, setChecked] = useState(policiesData.accepted);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { bookingType, bookingId, accepted, acceptedAt, policies } = policiesData;

  async function handleAccept() {
    if (!checked || accepted || submitting || disabled) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await apiFetch<AcceptPoliciesResponse>(
        `/bookings/${bookingType}/${bookingId}/accept-policies`,
        {
          method: "POST",
          body: { accepted: true },
        },
      );
      onAccepted(res.acceptedAt);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not record policy acceptance.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <ShieldCheckIcon className="size-5 text-primary" />
          Provider Policies
        </CardTitle>
        <CardDescription>
          Review and accept the cancellation and booking rules before payment.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-5">
        {bookingType === "flight" ? (
          <div className="space-y-4 text-sm">
            <div>
              <h3 className="mb-2 font-medium">Baggage Allowance</h3>
              {policies.segmentBaggage.length === 0 ? (
                <p className="text-muted-foreground">No baggage policy details available.</p>
              ) : (
                <div className="space-y-2">
                  {policies.segmentBaggage.map((seg, idx) => (
                    <div
                      key={`${seg.segment}-${idx}`}
                      className="rounded-lg border border-border bg-muted/40 p-3"
                    >
                      <p className="font-medium capitalize">
                        {seg.segment}
                        {seg.flightNumber ? ` (${seg.flightNumber})` : ""} — {seg.cabinClass}
                      </p>
                      <p className="mt-1 text-muted-foreground">
                        Free checked bags: {seg.freeBaggageCount} bag(s), max{" "}
                        {seg.baggageMaxWeightKg} kg each.
                      </p>
                      <p className="text-muted-foreground">
                        Extra bags: up to {seg.maxExtraBagsPerPassenger} per passenger at{" "}
                        {formatMoney(seg.extraBagPrice, PLATFORM_CURRENCY)} each.
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <Separator />

            <div>
              <h3 className="mb-2 font-medium">Cancellation Policy</h3>
              {policies.cancellationTiers.length === 0 ? (
                <p className="text-muted-foreground">
                  Non-refundable: 0% refund on user cancellation.
                </p>
              ) : (
                <ul className="space-y-1.5 text-muted-foreground">
                  {policies.cancellationTiers.map((tier) => (
                    <li key={tier.daysBefore} className="flex justify-between gap-4">
                      <span>{tier.daysBefore}+ days before departure</span>
                      <span className="font-medium text-foreground">
                        {tier.refundPercentage}% refund
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-2 text-xs text-muted-foreground">
                Cancellations closer to departure than the lowest tier receive a 0% refund.
              </p>
            </div>
          </div>
        ) : (
          <div className="space-y-4 text-sm">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-lg border border-border bg-muted/40 p-3">
                <p className="text-xs text-muted-foreground">Check-in time</p>
                <p className="font-medium">{policies.checkInTime || "Standard check-in"}</p>
              </div>
              <div className="rounded-lg border border-border bg-muted/40 p-3">
                <p className="text-xs text-muted-foreground">Check-out time</p>
                <p className="font-medium">{policies.checkOutTime || "Standard check-out"}</p>
              </div>
            </div>

            <Separator />

            <div>
              <h3 className="mb-2 font-medium">Cancellation Policy</h3>
              {policies.cancellationTiers.length === 0 ? (
                <p className="text-muted-foreground">
                  Non-refundable: 0% refund on user cancellation.
                </p>
              ) : (
                <ul className="space-y-1.5 text-muted-foreground">
                  {policies.cancellationTiers.map((tier) => (
                    <li key={tier.daysBefore} className="flex justify-between gap-4">
                      <span>{tier.daysBefore}+ days before check-in</span>
                      <span className="font-medium text-foreground">
                        {tier.refundPercentage}% refund
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-2 text-xs text-muted-foreground">
                Cancellations closer to check-in than the lowest tier receive a 0% refund.
              </p>
            </div>
          </div>
        )}

        <Separator />

        <FormAlert message={error} />

        {accepted ? (
          <div className="flex items-center gap-2 rounded-lg border border-primary/30 bg-primary/10 px-3 py-2.5 text-sm text-primary">
            <CheckCircle2Icon className="size-4 shrink-0" />
            <span>
              Policies accepted
              {acceptedAt ? ` on ${formatAcceptedAt(acceptedAt)}` : ""}.
            </span>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-start gap-3">
              <Checkbox
                id="accept-policies"
                checked={checked}
                onCheckedChange={(val) => setChecked(val === true)}
                disabled={disabled || submitting}
              />
              <Label htmlFor="accept-policies" className="cursor-pointer leading-snug">
                I have read and accept the provider&apos;s cancellation, baggage/stay, and
                booking policies.
              </Label>
            </div>

            <Button
              type="button"
              onClick={handleAccept}
              disabled={!checked || submitting || disabled}
            >
              {submitting && <Spinner />}
              Accept Policies &amp; Continue to Payment
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
