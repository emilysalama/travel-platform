"use client";
// Create an itinerary (ITN-01): title, one or more countries, start date, visibility.
// On success the user goes straight to the editor to add days.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";

import { FormAlert } from "@/components/common/error-state";
import { Button, buttonVariants } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { apiFetch } from "@/lib/api";
import { applyApiErrors } from "@/lib/api/form";

import { CountryPicker, canonicalCountries, validateCountries } from "./country-picker";
import { TITLE_MAX } from "./limits";
import type { ItineraryDetail } from "./types";

type CreateValues = { title: string; countries: string[]; startDate: string; isPublic: boolean };

export function CreateItineraryForm() {
  const router = useRouter();
  const uid = useId();
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<CreateValues>({
    defaultValues: { title: "", countries: [], startDate: "", isPublic: false },
  });

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      const created = await apiFetch<ItineraryDetail>("/itineraries", {
        method: "POST",
        body: {
          title: values.title.trim(),
          countries: canonicalCountries(values.countries),
          startDate: values.startDate,
          isPublic: values.isPublic,
        },
      });
      toast.success("Itinerary created. Now add your days.");
      router.push(`/itineraries/${created._id}/edit`);
    } catch (error) {
      setFormError(applyApiErrors(error, setError));
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-6">
      <FormAlert message={formError} />

      <Field data-invalid={!!errors.title}>
        <FieldLabel htmlFor={`${uid}-title`}>Title</FieldLabel>
        <Input
          id={`${uid}-title`}
          placeholder="e.g. Two weeks in Italy and France"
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
            <FieldDescription>Add one or more countries you&apos;re visiting.</FieldDescription>
            <FieldError errors={[{ message: errors.countries?.message }]} />
          </Field>
        )}
      />

      <Field data-invalid={!!errors.startDate}>
        <FieldLabel htmlFor={`${uid}-start`}>Start date</FieldLabel>
        <Input
          id={`${uid}-start`}
          type="date"
          aria-invalid={!!errors.startDate}
          {...register("startDate", { required: "Choose a start date." })}
        />
        <FieldDescription>Each day&apos;s date is worked out from this.</FieldDescription>
        <FieldError errors={[errors.startDate]} />
      </Field>

      <Controller
        name="isPublic"
        control={control}
        render={({ field }) => (
          <div className="flex items-center gap-3">
            <Switch id={`${uid}-public`} checked={field.value} onCheckedChange={field.onChange} />
            <FieldLabel htmlFor={`${uid}-public`}>
              Public: others can find and copy this itinerary
            </FieldLabel>
          </div>
        )}
      />

      <div className="flex gap-2">
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? "Creating…" : "Create itinerary"}
        </Button>
        <Link href="/itineraries" className={buttonVariants({ variant: "outline" })}>
          Cancel
        </Link>
      </div>
    </form>
  );
}