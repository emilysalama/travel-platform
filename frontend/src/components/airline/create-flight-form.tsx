"use client";
// FLT-03 / FLT-02 create flight (Member 2, Halla). The airline comes from the logged-in
// moderator on the backend, never from the form. Times are typed in each airport's local time and
// sent as "YYYY-MM-DDTHH:mm"; the backend converts them to UTC with the airport's time zone.
import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { FormAlert } from "@/components/common/error-state";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { apiFetch, applyApiErrors } from "@/lib/api";
import { AirportSelect } from "./airport-select";
import { checkFlightTimes } from "./flight-time-checks";
import type { CreatedFlight, CreateFlightBody } from "./flight-types";
import { LocalTimeHint } from "./local-time-hint";
import { useAirports } from "./use-reference-data";

const LOCAL_DATE_TIME = /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d$/;

const schema = z
  .object({
    flightNumber: z.string().trim().min(1, "Enter the flight number"),
    departureAirport: z.string({ error: "Choose the departure airport" }).min(1, "Choose the departure airport"),
    arrivalAirport: z.string({ error: "Choose the arrival airport" }).min(1, "Choose the arrival airport"),
    departureLocalDateTime: z.string().regex(LOCAL_DATE_TIME, "Enter the local departure date and time"),
    arrivalLocalDateTime: z.string().regex(LOCAL_DATE_TIME, "Enter the local arrival date and time"),
  })
  .refine((v) => v.departureAirport !== v.arrivalAirport, {
    path: ["arrivalAirport"],
    message: "Departure and arrival airports must be different",
  });
type Values = z.infer<typeof schema>;

export function CreateFlightForm() {
  const router = useRouter();
  const { data: airports } = useAirports();
  const [formError, setFormError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      flightNumber: "",
      departureAirport: "",
      arrivalAirport: "",
      departureLocalDateTime: "",
      arrivalLocalDateTime: "",
    },
  });
  const [departureAirport, arrivalAirport, departureLocal, arrivalLocal] = useWatch({
    control,
    name: ["departureAirport", "arrivalAirport", "departureLocalDateTime", "arrivalLocalDateTime"],
  });

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    const tz = (code: string) => airports?.find((a) => a.iataCode === code)?.timeZone;
    const departureTimeZone = tz(values.departureAirport);
    const arrivalTimeZone = tz(values.arrivalAirport);
    if (departureTimeZone && arrivalTimeZone) {
      const timeErrors = checkFlightTimes({
        departureLocal: values.departureLocalDateTime,
        arrivalLocal: values.arrivalLocalDateTime,
        departureTimeZone,
        arrivalTimeZone,
      });
      if (timeErrors.departureLocal) setError("departureLocalDateTime", { message: timeErrors.departureLocal });
      if (timeErrors.arrivalLocal) setError("arrivalLocalDateTime", { message: timeErrors.arrivalLocal });
      if (timeErrors.departureLocal || timeErrors.arrivalLocal) return;
    }

    const body: CreateFlightBody = { ...values, flightNumber: values.flightNumber.toUpperCase() };
    try {
      const created = await apiFetch<CreatedFlight>("/flights", { method: "POST", body });
      setDone(true);
      toast.success(`Flight ${created.flightNumber} created. Next, set up its cabins.`);
      router.push(`/dashboard/airline/flights/${created._id}`);
    } catch (error) {
      setFormError(applyApiErrors(error, setError));
    }
  });

  const busy = isSubmitting || done;

  return (
    <form onSubmit={onSubmit} noValidate className="max-w-2xl space-y-6">
      <FormAlert message={formError} />
      <FieldGroup>
        <Field data-invalid={!!errors.flightNumber}>
          <FieldLabel htmlFor="flightNumber">Flight number</FieldLabel>
          <Input
            id="flightNumber"
            placeholder="MS 777"
            autoComplete="off"
            aria-invalid={!!errors.flightNumber}
            {...register("flightNumber")}
          />
          <FieldError errors={[errors.flightNumber]} />
        </Field>

        <div className="grid gap-6 sm:grid-cols-2">
          <Field data-invalid={!!errors.departureAirport}>
            <FieldLabel htmlFor="departureAirport">From</FieldLabel>
            <Controller
              name="departureAirport"
              control={control}
              render={({ field, fieldState }) => (
                <AirportSelect
                  id="departureAirport"
                  name={field.name}
                  value={field.value || null}
                  onChange={(code) => field.onChange(code ?? "")}
                  onBlur={field.onBlur}
                  excludeCodes={arrivalAirport ? [arrivalAirport] : []}
                  invalid={!!fieldState.error}
                />
              )}
            />
            <FieldError errors={[errors.departureAirport]} />
          </Field>
          <Field data-invalid={!!errors.arrivalAirport}>
            <FieldLabel htmlFor="arrivalAirport">To</FieldLabel>
            <Controller
              name="arrivalAirport"
              control={control}
              render={({ field, fieldState }) => (
                <AirportSelect
                  id="arrivalAirport"
                  name={field.name}
                  value={field.value || null}
                  onChange={(code) => field.onChange(code ?? "")}
                  onBlur={field.onBlur}
                  excludeCodes={departureAirport ? [departureAirport] : []}
                  invalid={!!fieldState.error}
                />
              )}
            />
            <FieldError errors={[errors.arrivalAirport]} />
          </Field>
        </div>

        <div className="grid gap-6 sm:grid-cols-2">
          <Field data-invalid={!!errors.departureLocalDateTime}>
            <FieldLabel htmlFor="departureLocalDateTime">Departure (local time)</FieldLabel>
            <Input
              id="departureLocalDateTime"
              type="datetime-local"
              step={60}
              aria-invalid={!!errors.departureLocalDateTime}
              {...register("departureLocalDateTime")}
            />
            {errors.departureLocalDateTime ? (
              <FieldError errors={[errors.departureLocalDateTime]} />
            ) : (
              <LocalTimeHint iataCode={departureAirport} local={departureLocal} />
            )}
          </Field>
          <Field data-invalid={!!errors.arrivalLocalDateTime}>
            <FieldLabel htmlFor="arrivalLocalDateTime">Arrival (local time)</FieldLabel>
            <Input
              id="arrivalLocalDateTime"
              type="datetime-local"
              step={60}
              aria-invalid={!!errors.arrivalLocalDateTime}
              {...register("arrivalLocalDateTime")}
            />
            {errors.arrivalLocalDateTime ? (
              <FieldError errors={[errors.arrivalLocalDateTime]} />
            ) : (
              <LocalTimeHint iataCode={arrivalAirport} local={arrivalLocal} />
            )}
          </Field>
        </div>
      </FieldGroup>

      <p className="text-sm text-muted-foreground">
        Times are stored in UTC. After creating the flight you set up its cabins, baggage and cancellation policy.
      </p>
      <div className="flex flex-col-reverse gap-3 sm:flex-row">
        <Button asChild variant="outline">
          <Link href="/dashboard/airline/flights">Cancel</Link>
        </Button>
        <Button type="submit" disabled={busy}>
          {busy ? "Creating…" : "Create flight"}
        </Button>
      </div>
    </form>
  );
}
