"use client";
// Profile edit (ACC-09): PATCH /users/me with only the fields that changed.
// An empty phone removes it. Currency options come from the seeded countries
// (useCurrencies, GEN-12); the current value is always kept as an option.
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { useCurrencies } from "@/components/airline/use-reference-data";
import { FormAlert } from "@/components/common/error-state";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { apiFetch, applyApiErrors, type Role } from "@/lib/api";
import { CURRENT_USER_KEY } from "@/lib/auth/use-current-user";

// Response of GET/PATCH /users/me
export interface Profile {
  id: string;
  name: string;
  email: string;
  phone?: string;
  preferredCurrency?: string;
  role: Role;
  status: string;
  mustChangePassword: boolean;
  createdAt?: string;
}

// Same rules as UpdateProfileDto
const PHONE_REGEX = /^\+?[0-9][0-9\s\-()]{5,18}[0-9]$/;

const profileSchema = z.object({
  name: z.string().trim().min(1, "Name cannot be empty").max(100, "Use at most 100 characters."),
  phone: z
    .string()
    .trim()
    .refine((v) => v === "" || PHONE_REGEX.test(v), "Phone number is invalid"),
  preferredCurrency: z.string(),
});
type ProfileValues = z.infer<typeof profileSchema>;

function toValues(p: Profile): ProfileValues {
  return { name: p.name ?? "", phone: p.phone ?? "", preferredCurrency: p.preferredCurrency ?? "" };
}

export function ProfileForm({ profile }: { profile: Profile }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const currencies = useCurrencies();
  const [formError, setFormError] = useState<string | null>(null);

  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting, isDirty, defaultValues },
  } = useForm<ProfileValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: toValues(profile),
  });

  const current = defaultValues?.preferredCurrency ?? "";
  const options = Array.from(new Set([...(currencies.data ?? []), ...(current ? [current] : [])])).sort();
  const noList = !currencies.isLoading && (currencies.data ?? []).length === 0;

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    const body: Partial<ProfileValues> = {};
    if (values.name !== (defaultValues?.name ?? "")) body.name = values.name;
    if (values.phone !== (defaultValues?.phone ?? "")) body.phone = values.phone;
    if (values.preferredCurrency && values.preferredCurrency !== current) {
      body.preferredCurrency = values.preferredCurrency;
    }
    if (Object.keys(body).length === 0) return;

    try {
      const updated = await apiFetch<Profile>("/users/me", { method: "PATCH", body });
      reset(toValues(updated));
      toast.success("Your profile was updated.");
      await queryClient.invalidateQueries({ queryKey: CURRENT_USER_KEY });
      router.refresh();
    } catch (error) {
      setFormError(applyApiErrors(error, setError));
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-6">
      <FormAlert message={formError} />
      <FieldGroup>
        <Field data-invalid={!!errors.name}>
          <FieldLabel htmlFor="name">Name</FieldLabel>
          <Input id="name" autoComplete="name" aria-invalid={!!errors.name} {...register("name")} />
          <FieldError errors={[errors.name]} />
        </Field>
        <Field data-invalid={!!errors.phone}>
          <FieldLabel htmlFor="phone">Phone (optional)</FieldLabel>
          <Input
            id="phone"
            type="tel"
            autoComplete="tel"
            placeholder="e.g. +20 100 123 4567"
            aria-invalid={!!errors.phone}
            {...register("phone")}
          />
          {errors.phone ? (
            <FieldError errors={[errors.phone]} />
          ) : (
            <FieldDescription>Leave empty to remove your phone number.</FieldDescription>
          )}
        </Field>
        <Field data-invalid={!!errors.preferredCurrency}>
          <FieldLabel htmlFor="preferredCurrency">Preferred currency</FieldLabel>
          <Controller
            control={control}
            name="preferredCurrency"
            render={({ field }) => (
              <Select
                value={field.value || undefined}
                onValueChange={field.onChange}
                disabled={options.length === 0}
              >
                <SelectTrigger id="preferredCurrency" className="w-full sm:w-48" aria-invalid={!!errors.preferredCurrency}>
                  <SelectValue placeholder={currencies.isLoading ? "Loading…" : "Select a currency"} />
                </SelectTrigger>
                <SelectContent>
                  {options.map((code) => (
                    <SelectItem key={code} value={code}>
                      {code}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
          {errors.preferredCurrency ? (
            <FieldError errors={[errors.preferredCurrency]} />
          ) : noList ? (
            <FieldDescription>The list of currencies isn&apos;t available yet. Please try again later.</FieldDescription>
          ) : null}
        </Field>
      </FieldGroup>
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Button
          type="button"
          variant="outline"
          disabled={!isDirty || isSubmitting}
          onClick={() => {
            reset();
            setFormError(null);
          }}
        >
          Discard changes
        </Button>
        <Button type="submit" disabled={!isDirty || isSubmitting}>
          {isSubmitting ? "Saving…" : "Save changes"}
        </Button>
      </div>
    </form>
  );
}
