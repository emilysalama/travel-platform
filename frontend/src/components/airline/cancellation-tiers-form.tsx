"use client";
// FLT-09 cancellation refund tiers for one flight (Member 2, Halla):
// PATCH /api/flights/:id/cancellation-policy { cancellationPolicy: [{ daysBeforeDeparture, refundPercentage }] }.
// Rule used when a passenger cancels: the tier with the highest threshold that is <= the days left
// before departure; no matching tier means a 0% refund.
import { zodResolver } from "@hookform/resolvers/zod";
import { PlusIcon, Trash2Icon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useFieldArray, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { FormAlert } from "@/components/common/error-state";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { apiFetch, applyApiErrors } from "@/lib/api";
import type { CancellationTier, SetCancellationPolicyBody } from "./flight-types";

const schema = z.object({
  cancellationPolicy: z
    .array(
      z.object({
        daysBeforeDeparture: z
          .number({ error: "Enter the number of days" })
          .int("Use a whole number of days")
          .min(0, "Days cannot be negative"),
        refundPercentage: z
          .number({ error: "Enter the refund %" })
          .min(0, "Refund must be between 0 and 100")
          .max(100, "Refund must be between 0 and 100"),
      }),
    )
    .superRefine((tiers, ctx) => {
      const seen = new Set<number>();
      tiers.forEach((tier, i) => {
        if (seen.has(tier.daysBeforeDeparture)) {
          ctx.addIssue({ code: "custom", path: [i, "daysBeforeDeparture"], message: "Cancellation thresholds must be unique" });
        }
        seen.add(tier.daysBeforeDeparture);
      });
    }),
});
type Values = z.infer<typeof schema>;

function describeTiers(tiers: CancellationTier[]): string[] {
  const valid = tiers
    .filter((t) => Number.isInteger(t.daysBeforeDeparture) && Number.isFinite(t.refundPercentage))
    .sort((a, b) => b.daysBeforeDeparture - a.daysBeforeDeparture);
  if (valid.length === 0) return ["No tiers: cancelling never gives a refund."];
  const lines = valid.map((t, i) => {
    const upper = i === 0 ? null : valid[i - 1].daysBeforeDeparture;
    const range = upper === null ? `${t.daysBeforeDeparture} or more days` : `${t.daysBeforeDeparture}–${upper - 1} days`;
    return `${range} before departure: ${t.refundPercentage}% refund`;
  });
  const lowest = valid[valid.length - 1].daysBeforeDeparture;
  if (lowest > 0) lines.push(`Less than ${lowest} ${lowest === 1 ? "day" : "days"} before departure: no refund`);
  return lines;
}

export function CancellationTiersForm({ flightId, tiers }: { flightId: string; tiers: CancellationTier[] }) {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    control,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { cancellationPolicy: tiers } });
  const { fields, append, remove } = useFieldArray({ control, name: "cancellationPolicy" });
  const rows = useWatch({ control, name: "cancellationPolicy" }) ?? [];

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    const body: SetCancellationPolicyBody = values;
    try {
      await apiFetch(`/flights/${flightId}/cancellation-policy`, { method: "PATCH", body });
      toast.success("Cancellation policy saved.");
      reset(values);
      router.refresh();
    } catch (error) {
      setFormError(applyApiErrors(error, setError));
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="max-w-2xl space-y-6">
      <FormAlert message={formError ?? errors.cancellationPolicy?.root?.message ?? errors.cancellationPolicy?.message} />
      <p className="text-sm text-muted-foreground">
        When a passenger cancels, the tier with the highest number of days that is still less than or equal to the
        days left before departure decides the refund. If no tier matches, the refund is 0%.
      </p>

      <div className="space-y-3">
        {fields.map((field, index) => {
          const e = errors.cancellationPolicy?.[index];
          return (
            <div key={field.id} className="grid gap-3 rounded-lg border border-border p-4 sm:grid-cols-[1fr_1fr_auto] sm:items-start">
              <Field data-invalid={!!e?.daysBeforeDeparture}>
                <FieldLabel htmlFor={`tier-${index}-days`}>Days before departure</FieldLabel>
                <Input id={`tier-${index}-days`} type="number" min={0} step={1} inputMode="numeric"
                  aria-invalid={!!e?.daysBeforeDeparture}
                  {...register(`cancellationPolicy.${index}.daysBeforeDeparture`, { valueAsNumber: true })} />
                <FieldError errors={[e?.daysBeforeDeparture]} />
              </Field>
              <Field data-invalid={!!e?.refundPercentage}>
                <FieldLabel htmlFor={`tier-${index}-refund`}>Refund %</FieldLabel>
                <Input id={`tier-${index}-refund`} type="number" min={0} max={100} step="any" inputMode="decimal"
                  aria-invalid={!!e?.refundPercentage}
                  {...register(`cancellationPolicy.${index}.refundPercentage`, { valueAsNumber: true })} />
                <FieldError errors={[e?.refundPercentage]} />
              </Field>
              <Button type="button" variant="ghost" className="sm:mt-6" onClick={() => remove(index)}
                aria-label={`Remove tier ${index + 1}`}>
                <Trash2Icon />
                Remove
              </Button>
            </div>
          );
        })}
        <Button type="button" variant="outline"
          onClick={() => append({ daysBeforeDeparture: Number.NaN, refundPercentage: Number.NaN })}>
          <PlusIcon />
          Add tier
        </Button>
      </div>

      <div className="rounded-lg bg-muted p-4 text-sm">
        <p className="mb-2 font-medium">What passengers get</p>
        <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
          {describeTiers(rows).map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </div>

      <Button type="submit" disabled={!isDirty || isSubmitting}>
        {isSubmitting ? "Saving…" : "Save cancellation policy"}
      </Button>
    </form>
  );
}
