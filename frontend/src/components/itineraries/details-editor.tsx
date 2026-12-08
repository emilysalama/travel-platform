"use client";
// Edit an itinerary's title, countries and start date (ITN-01).
// Day dates are derived from the start date, so changing it moves every day.
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";

import { FormAlert } from "@/components/common/error-state";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { apiFetch } from "@/lib/api";
import { applyApiErrors } from "@/lib/api/form";

import { CountryPicker, canonicalCountries, validateCountries } from "./country-picker";
import { TITLE_MAX } from "./limits";
import type { ItineraryDetail } from "./types";

type DetailsValues = { title: string; countries: string[]; startDate: string };

export function ItineraryDetailsCard({ itinerary }: { itinerary: ItineraryDetail }) {
  const router = useRouter();
  const uid = useId();
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    control,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<DetailsValues>({
    defaultValues: {
      title: itinerary.title,
      countries: itinerary.countries,
      // "2026-12-25T00:00:00.000Z" → "2026-12-25" for the date input
      startDate: itinerary.startDate.slice(0, 10),
    },
  });

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    const body = {
      title: values.title.trim(),
      countries: canonicalCountries(values.countries),
      startDate: values.startDate,
    };
    try {
      await apiFetch(`/itineraries/${itinerary._id}`, { method: "PATCH", body });
      toast.success("Details saved");
      reset(body);
      router.refresh();
    } catch (error) {
      setFormError(applyApiErrors(error, setError));
    }
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>Details</CardTitle>
        <CardDescription>
          Title, countries and start date. Changing the start date moves every day&apos;s date.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={onSubmit} noValidate className="space-y-6">
          <FormAlert message={formError} />

          <Field data-invalid={!!errors.title}>
            <FieldLabel htmlFor={`${uid}-title`}>Title</FieldLabel>
            <Input
              id={`${uid}-title`}
              aria-invalid={!!errors.title}
              {...register("title", {
                validate: (v) => v.trim() !== "" || "Enter a title.",
                maxLength: { value: TITLE_MAX, message: `At most ${TITLE_MAX} characters.` },
              })}
            />
            <FieldError errors={[errors.title]} />
          </Field>

          <Controller
            name="countries"
            control={control}
            rules={{ validate: validateCountries }}
            render={({ field }) => (
              <Field data-invalid={!!errors.countries}>
                <FieldLabel htmlFor={`${uid}-countries`}>Countries</FieldLabel>
                <CountryPicker
                  id={`${uid}-countries`}
                  value={field.value}
                  onChange={field.onChange}
                  invalid={!!errors.countries}
                />
                <FieldError errors={[{ message: errors.countries?.message }]} />
              </Field>
            )}
          />

          <Field data-invalid={!!errors.startDate}>
            <FieldLabel htmlFor={`${uid}-start`}>Start date</FieldLabel>
            <Input
              id={`${uid}-start`}
              type="date"
              className="w-fit"
              aria-invalid={!!errors.startDate}
              {...register("startDate", { required: "Choose a start date." })}
            />
            <FieldDescription>Day 1 is on this date; the other days follow.</FieldDescription>
            <FieldError errors={[errors.startDate]} />
          </Field>

          <div className="flex gap-2">
            <Button type="submit" disabled={!isDirty || isSubmitting}>
              {isSubmitting ? "Saving…" : "Save details"}
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={!isDirty || isSubmitting}
              onClick={() => {
                reset();
                setFormError(null);
              }}
            >
              Undo changes
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}