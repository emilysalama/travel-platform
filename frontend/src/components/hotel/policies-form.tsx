
"use client";

import { useState } from "react";
import { toast } from "sonner";

import { apiFetch } from "@/lib/api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export interface CancellationTier {
  daysBefore: number;
  refundPercentage: number;
}

export interface HotelPolicy {
  _id?: string;
  checkInTime: string;
  checkOutTime: string;
  cancellationTiers?: CancellationTier[];
}

interface PoliciesFormProps {
  hotelId: string;
  initialPolicy: HotelPolicy | null;
}

interface TierInput {
  id: number;
  daysBefore: string;
  refundPercentage: string;
}

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

function getErrorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : "An unexpected error occurred. Please try again.";
}

// The messages are shown above the form; bring them into view after saving.
function scrollToMessages() {
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function makeTierInputs(
  tiers: CancellationTier[] = [],
): TierInput[] {
  return tiers.map((tier, index) => ({
    id: index,
    daysBefore: String(tier.daysBefore),
    refundPercentage: String(tier.refundPercentage),
  }));
}

export function HotelPoliciesForm({
  hotelId,
  initialPolicy,
}: PoliciesFormProps) {
  const [checkInTime, setCheckInTime] = useState(
    initialPolicy?.checkInTime ?? "14:00",
  );

  const [checkOutTime, setCheckOutTime] = useState(
    initialPolicy?.checkOutTime ?? "12:00",
  );

  const [tiers, setTiers] = useState<TierInput[]>(() =>
    makeTierInputs(initialPolicy?.cancellationTiers),
  );

  const [nextTierId, setNextTierId] = useState(
    initialPolicy?.cancellationTiers?.length ?? 0,
  );

  const [hasPolicy, setHasPolicy] = useState(
    initialPolicy !== null,
  );

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  function addTier() {
    setError("");
    setSuccess("");

    setTiers((previous) => [
      ...previous,
      {
        id: nextTierId,
        daysBefore: "",
        refundPercentage: "",
      },
    ]);

    setNextTierId((previous) => previous + 1);
  }

  function updateTier(
    id: number,
    field: "daysBefore" | "refundPercentage",
    value: string,
  ) {
    setTiers((previous) =>
      previous.map((tier) =>
        tier.id === id
          ? { ...tier, [field]: value }
          : tier,
      ),
    );

    setSuccess("");
  }

  function removeTier(id: number) {
    setTiers((previous) =>
      previous.filter((tier) => tier.id !== id),
    );
    setError("");
    setSuccess("");
  }

  function validateForm(): CancellationTier[] | null {
    if (
      !TIME_PATTERN.test(checkInTime) ||
      !TIME_PATTERN.test(checkOutTime)
    ) {
      setError(
        "Check-in and check-out must use a valid HH:mm time.",
      );
      return null;
    }

    const parsedTiers: CancellationTier[] = [];
    const usedDays = new Set<number>();

    for (let index = 0; index < tiers.length; index++) {
      const tier = tiers[index];
      const rowNumber = index + 1;

      if (
        tier.daysBefore.trim() === "" ||
        tier.refundPercentage.trim() === ""
      ) {
        setError(
          `Cancellation tier ${rowNumber}: both fields are required.`,
        );
        return null;
      }

      const days = Number(tier.daysBefore);
      const percentage = Number(tier.refundPercentage);

      if (!Number.isInteger(days) || days < 0) {
        setError(
          `Cancellation tier ${rowNumber}: days before check-in must be a whole number of at least 0.`,
        );
        return null;
      }

      if (
        !Number.isFinite(percentage) ||
        percentage < 0 ||
        percentage > 100
      ) {
        setError(
          `Cancellation tier ${rowNumber}: refund percentage must be between 0 and 100.`,
        );
        return null;
      }

      if (usedDays.has(days)) {
        setError(
          `Cancellation tier ${rowNumber}: days-before thresholds must be unique.`,
        );
        return null;
      }

      usedDays.add(days);

      parsedTiers.push({
        daysBefore: days,
        refundPercentage: percentage,
      });
    }

    return parsedTiers;
  }

  async function savePolicies(
    event: React.FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();
    setError("");
    setSuccess("");

    const parsedTiers = validateForm();

    if (parsedTiers === null) {
      scrollToMessages();
      return;
    }

    setSaving(true);

    try {
      await apiFetch(`/hotels/${hotelId}/policies`, {
        method: "PATCH",
        body: {
          checkInTime,
          checkOutTime,
          cancellationTiers: parsedTiers,
        },
      });

      setHasPolicy(true);
      setSuccess("Hotel policies saved successfully.");
      toast.success("Hotel policies saved");
    } catch (cause) {
      setError(getErrorMessage(cause));
      scrollToMessages();
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={savePolicies} className="space-y-6">
      {error && (
        <div
          role="alert"
          className="rounded-md border border-destructive p-4 text-sm text-destructive"
        >
          {error}
        </div>
      )}

      {success && (
        <div
          role="status"
          className="rounded-md border bg-muted p-4 text-sm"
        >
          {success}
        </div>
      )}

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <CardTitle>Check-in and check-out</CardTitle>
            <Badge variant={hasPolicy ? "default" : "secondary"}>
              {hasPolicy ? "Policy configured" : "Not configured"}
            </Badge>
          </div>
        </CardHeader>

        <CardContent className="space-y-5">
          {!hasPolicy && (
            <p className="text-sm text-muted-foreground">
              Your hotel does not have a policy yet.
              Set both times to create your first policy.
            </p>
          )}

          <div className="grid gap-5 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="check-in-time">
                Check-in time
              </Label>

              <Input
                id="check-in-time"
                type="time"
                required
                step={60}
                value={checkInTime}
                onChange={(event) => {
                  setCheckInTime(event.target.value);
                  setSuccess("");
                }}
              />

              <p className="text-xs text-muted-foreground">
                Time guests may check in, using a 24-hour clock.
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="check-out-time">
                Check-out time
              </Label>

              <Input
                id="check-out-time"
                type="time"
                required
                step={60}
                value={checkOutTime}
                onChange={(event) => {
                  setCheckOutTime(event.target.value);
                  setSuccess("");
                }}
              />

              <p className="text-xs text-muted-foreground">
                Time guests must check out, using a 24-hour clock.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <CardTitle>Cancellation and refund policy</CardTitle>

            <Button
              type="button"
              variant="outline"
              onClick={addTier}
            >
              Add cancellation tier
            </Button>
          </div>
        </CardHeader>

        <CardContent className="space-y-5">
          <p className="text-sm text-muted-foreground">
            Set the refund percentage based on how many days
            before check-in a guest cancels. Each threshold must
            be unique.
          </p>

          {tiers.length === 0 ? (
            <div className="rounded-lg border border-dashed p-5">
              <p className="font-medium">
                No cancellation tiers configured
              </p>

              <p className="mt-1 text-sm text-muted-foreground">
                Add cancellation tiers to define refund rules.
                Saving with no tiers will send an empty list.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {tiers.map((tier, index) => (
                <div
                  key={tier.id}
                  className="rounded-lg border p-4"
                >
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                    <h3 className="font-medium">
                      Cancellation tier {index + 1}
                    </h3>

                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => removeTier(tier.id)}
                    >
                      Remove tier
                    </Button>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor={`days-${tier.id}`}>
                        Days before check-in
                      </Label>

                      <Input
                        id={`days-${tier.id}`}
                        type="number"
                        min={0}
                        step={1}
                        required
                        placeholder="7"
                        value={tier.daysBefore}
                        onChange={(event) =>
                          updateTier(
                            tier.id,
                            "daysBefore",
                            event.target.value,
                          )
                        }
                      />
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor={`refund-${tier.id}`}>
                        Refund percentage (%)
                      </Label>

                      <Input
                        id={`refund-${tier.id}`}
                        type="number"
                        min={0}
                        max={100}
                        step="any"
                        required
                        placeholder="100"
                        value={tier.refundPercentage}
                        onChange={(event) =>
                          updateTier(
                            tier.id,
                            "refundPercentage",
                            event.target.value,
                          )
                        }
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="rounded-md bg-muted p-4">
            <p className="mb-2 text-sm font-medium">
              Example cancellation rules
            </p>

            <div className="space-y-1 text-sm text-muted-foreground">
              <p>7 days before check-in → 100% refund</p>
              <p>3 days before check-in → 50% refund</p>
              <p>0 days before check-in → 0% refund</p>
            </div>

            <p className="mt-2 text-xs text-muted-foreground">
              These are examples only. They are not saved unless
              you add them above.
            </p>
          </div>
        </CardContent>
      </Card>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={saving}>
          {saving
            ? "Saving policies..."
            : hasPolicy
              ? "Save policy changes"
              : "Create hotel policy"}
        </Button>

        <p className="text-xs text-muted-foreground">
          Changes are applied to your assigned hotel.
        </p>
      </div>
    </form>
  );
}
