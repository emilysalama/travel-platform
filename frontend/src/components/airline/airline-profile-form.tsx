"use client";
// FLT-01 airline profile (Member 2, Halla): the moderator edits their own airline's name and code
// with PATCH /api/airlines/me. There is no id in the URL: the backend uses the logged-in
// moderator's airline, so a moderator can never edit another airline.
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
import type { components } from "@/lib/api/schema";

const schema = z.object({
  name: z.string().trim().min(1, "Enter the airline name"),
  code: z.string().trim().min(1, "Enter the airline code"),
});
type Values = z.infer<typeof schema>;
type UpdateAirlineBody = components["schemas"]["UpdateAirlineDto"];

export function AirlineProfileForm({ name, code }: { name: string; code: string }) {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isSubmitting, isDirty, dirtyFields },
  } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { name, code } });

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    // Send only what changed (the backend rejects an empty update).
    const body: UpdateAirlineBody = {};
    if (dirtyFields.name) body.name = values.name.trim();
    if (dirtyFields.code) body.code = values.code.trim().toUpperCase();
    try {
      await apiFetch("/airlines/me", { method: "PATCH", body });
      toast.success("Airline profile saved.");
      reset({ name: values.name.trim(), code: values.code.trim().toUpperCase() });
      router.refresh();
    } catch (error) {
      setFormError(applyApiErrors(error, setError));
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="max-w-xl space-y-6">
      <FormAlert message={formError} />
      <FieldGroup>
        <Field data-invalid={!!errors.name}>
          <FieldLabel htmlFor="profile-name">Airline name</FieldLabel>
          <Input id="profile-name" autoComplete="off" aria-invalid={!!errors.name} {...register("name")} />
          <FieldError errors={[errors.name]} />
        </Field>
        <Field data-invalid={!!errors.code}>
          <FieldLabel htmlFor="profile-code">Airline code</FieldLabel>
          <Input id="profile-code" autoComplete="off" className="uppercase" aria-invalid={!!errors.code} {...register("code")} />
          {errors.code ? (
            <FieldError errors={[errors.code]} />
          ) : (
            <FieldDescription>Saved in capitals. Each airline needs its own code.</FieldDescription>
          )}
        </Field>
      </FieldGroup>
      <Button type="submit" disabled={!isDirty || isSubmitting}>
        {isSubmitting ? "Saving…" : "Save profile"}
      </Button>
    </form>
  );
}
