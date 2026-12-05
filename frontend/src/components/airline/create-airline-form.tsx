"use client";
// FLT-01 admin creates an airline (Member 2, Halla): POST /api/airlines { name, code }.
// The logo is not part of creation: the airline's moderator uploads it from the airline profile.
// A moderator is linked to the new airline on the "New moderator" page using the id shown here.
import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { FormAlert } from "@/components/common/error-state";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { apiFetch, applyApiErrors } from "@/lib/api";
import type { components } from "@/lib/api/schema";

const schema = z.object({
  name: z.string().trim().min(1, "Enter the airline name"),
  code: z.string().trim().min(1, "Enter the airline code"),
});
type Values = z.infer<typeof schema>;
type CreateAirlineBody = components["schemas"]["CreateAirlineDto"];

/** POST /api/airlines returns the stored airline document (its id is `_id`). */
interface CreatedAirline {
  _id: string;
  name: string;
  code: string;
}

export function CreateAirlineForm() {
  const [formError, setFormError] = useState<string | null>(null);
  const [created, setCreated] = useState<CreatedAirline | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { name: "", code: "" } });

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    const body: CreateAirlineBody = { name: values.name.trim(), code: values.code.trim().toUpperCase() };
    try {
      const airline = await apiFetch<CreatedAirline>("/airlines", { method: "POST", body });
      setCreated(airline);
      toast.success(`${airline.name} created.`);
    } catch (error) {
      setFormError(applyApiErrors(error, setError));
    }
  });

  if (created) {
    return (
      <div className="max-w-xl space-y-6">
        <Alert>
          <AlertTitle>
            {created.name} ({created.code}) was created
          </AlertTitle>
          <AlertDescription>
            <p>
              Airline id: <span className="font-mono">{created._id}</span>
            </p>
            <p>Next, create its moderator and choose this airline. The moderator can then add the logo and flights.</p>
          </AlertDescription>
        </Alert>
        <div className="flex flex-col gap-3 sm:flex-row">
          <Link href="/admin/moderators/new" className={buttonVariants()}>
            Create a moderator
          </Link>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setCreated(null);
              reset();
            }}
          >
            Create another airline
          </Button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate className="max-w-xl space-y-6">
      <FormAlert message={formError} />
      <FieldGroup>
        <Field data-invalid={!!errors.name}>
          <FieldLabel htmlFor="airline-name">Airline name</FieldLabel>
          <Input id="airline-name" autoComplete="off" placeholder="Cairo Air" aria-invalid={!!errors.name} {...register("name")} />
          <FieldError errors={[errors.name]} />
        </Field>
        <Field data-invalid={!!errors.code}>
          <FieldLabel htmlFor="airline-code">Airline code</FieldLabel>
          <Input id="airline-code" autoComplete="off" placeholder="CA" className="uppercase" aria-invalid={!!errors.code} {...register("code")} />
          {errors.code ? (
            <FieldError errors={[errors.code]} />
          ) : (
            <FieldDescription>Saved in capitals. Each airline needs its own code.</FieldDescription>
          )}
        </Field>
      </FieldGroup>
      <Button type="submit" disabled={isSubmitting}>
        {isSubmitting ? "Creating…" : "Create airline"}
      </Button>
    </form>
  );
}
