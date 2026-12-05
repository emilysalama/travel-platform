"use client";
// Create an itinerary (ITN-01): title, one or more countries, start date, visibility.
// On success the user goes straight to the editor to add days.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";

import { useCountries } from "@/components/airline/use-reference-data";
import { FormAlert } from "@/components/common/error-state";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { apiFetch } from "@/lib/api";
import { applyApiErrors } from "@/lib/api/form";

import type { ItineraryDetail } from "./types";

// Same limits as the backend (itinerary.constants.ts)
const TITLE_MAX = 100;
const COUNTRY_MAX = 100;
const COUNTRIES_MAX = 20;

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
          countries: values.countries,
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
        rules={{ validate: (v) => v.length > 0 || "Add at least one country." }}
        render={({ field }) => (
          <Field data-invalid={!!errors.countries}>
            <FieldLabel htmlFor={`${uid}-countries`}>Countries</FieldLabel>
            <CountriesInput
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

/**
 * Type a country and press Enter (or Add). Suggests the seeded countries from
 * Halla's useCountries() and uses their exact spelling; free text works while that list is empty.
 */
function CountriesInput({
  id,
  value,
  onChange,
  invalid,
}: {
  id: string;
  value: string[];
  onChange: (countries: string[]) => void;
  invalid: boolean;
}) {
  const listId = useId();
  const { data: known = [] } = useCountries();
  const [draft, setDraft] = useState("");
  const [hint, setHint] = useState<string | null>(null);

  function add() {
    const typed = draft.trim();
    if (!typed) return;
    const name = known.find((c) => c.name.toLowerCase() === typed.toLowerCase())?.name ?? typed;

    if (value.some((c) => c.toLowerCase() === name.toLowerCase())) {
      setHint(`${name} is already in the list.`);
      return;
    }
    if (value.length >= COUNTRIES_MAX) {
      setHint(`You can add at most ${COUNTRIES_MAX} countries.`);
      return;
    }
    if (name.length > COUNTRY_MAX) {
      setHint(`A country name can have at most ${COUNTRY_MAX} characters.`);
      return;
    }
    onChange([...value, name]);
    setDraft("");
    setHint(null);
  }

  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <Input
          id={id}
          list={listId}
          value={draft}
          placeholder="e.g. Italy"
          aria-invalid={invalid}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            // Enter adds the country instead of submitting the form
            if (e.key === "Enter") {
              e.preventDefault();
              add();
            }
          }}
        />
        <Button type="button" variant="outline" onClick={add}>
          Add
        </Button>
      </div>
      <datalist id={listId}>
        {known.map((c) => (
          <option key={c.code} value={c.name} />
        ))}
      </datalist>

      {hint && <p className="text-sm text-muted-foreground">{hint}</p>}

      {value.length > 0 && (
        <ul className="flex flex-wrap gap-2" aria-label="Selected countries">
          {value.map((country) => (
            <li key={country} className="flex items-center gap-1">
              <Badge variant="secondary">{country}</Badge>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                aria-label={`Remove ${country}`}
                onClick={() => onChange(value.filter((c) => c !== country))}
              >
                Remove
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}