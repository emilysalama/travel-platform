"use client";
// FLT-08 extra-baggage policy of the airline (Member 2, Halla): PUT /api/airlines/:id/baggage-policy.
// The backend copies it to every future Scheduled flight of the airline and to new flights.
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { FormAlert } from "@/components/common/error-state";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { apiFetch, applyApiErrors } from "@/lib/api";
import { PLATFORM_CURRENCY, type SetBaggagePolicyBody } from "./flight-types";

const schema = z.object({
  extraBagPrice: z.number({ error: "Enter the price per extra bag" }).positive("Price must be greater than 0"),
  maxExtraBagsPerPassenger: z
    .number({ error: "Enter the maximum number of extra bags" })
    .int("Use a whole number")
    .min(0, "Cannot be negative"),
});
type Values = z.infer<typeof schema>;

interface Props {
  airlineId: string;
  /** 0 means not set yet (the backend returns 0 for an unset policy). */
  extraBagPrice: number;
  maxExtraBagsPerPassenger: number;
}

export function BaggagePolicyForm({ airlineId, extraBagPrice, maxExtraBagsPerPassenger }: Props) {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      extraBagPrice: extraBagPrice > 0 ? extraBagPrice : Number.NaN,
      maxExtraBagsPerPassenger,
    },
  });

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    const body: SetBaggagePolicyBody = values;
    try {
      await apiFetch(`/airlines/${airlineId}/baggage-policy`, { method: "PUT", body });
      toast.success("Baggage policy saved and applied to your upcoming flights.");
      reset(values);
      router.refresh();
    } catch (error) {
      setFormError(applyApiErrors(error, setError));
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="max-w-xl space-y-6">
      <FormAlert message={formError} />
      <FieldGroup>
        <Field data-invalid={!!errors.extraBagPrice}>
          <FieldLabel htmlFor="extraBagPrice">Price per extra bag ({PLATFORM_CURRENCY})</FieldLabel>
          <Input id="extraBagPrice" type="number" min={0} step="0.01" inputMode="decimal"
            aria-invalid={!!errors.extraBagPrice} {...register("extraBagPrice", { valueAsNumber: true })} />
          <FieldError errors={[errors.extraBagPrice]} />
        </Field>
        <Field data-invalid={!!errors.maxExtraBagsPerPassenger}>
          <FieldLabel htmlFor="maxExtraBagsPerPassenger">Maximum extra bags per passenger</FieldLabel>
          <Input id="maxExtraBagsPerPassenger" type="number" min={0} step={1} inputMode="numeric"
            aria-invalid={!!errors.maxExtraBagsPerPassenger}
            {...register("maxExtraBagsPerPassenger", { valueAsNumber: true })} />
          {errors.maxExtraBagsPerPassenger ? (
            <FieldError errors={[errors.maxExtraBagsPerPassenger]} />
          ) : (
            <FieldDescription>Use 0 if passengers cannot buy extra bags.</FieldDescription>
          )}
        </Field>
      </FieldGroup>
      <p className="text-sm text-muted-foreground">
        Each extra bag has the same maximum weight as the free bags of the passenger&apos;s cabin.
      </p>
      <Button type="submit" disabled={!isDirty || isSubmitting}>
        {isSubmitting ? "Saving…" : "Save baggage policy"}
      </Button>
    </form>
  );
}
