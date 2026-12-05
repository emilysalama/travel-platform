"use client";
// FLT-05 edit a Scheduled flight (Member 2, Halla): times, airports (until the first booking),
// cabin prices and seat counts. PATCH /api/flights/:id/schedule takes only what changed; a new
// airport needs a new local time for that end. The backend still checks every rule (seats not
// below booked + held, airports locked after a booking, arrival after departure in UTC).
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Controller, useFieldArray, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { FormAlert } from "@/components/common/error-state";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { apiFetch, applyApiErrors } from "@/lib/api";
import { AirportSelect } from "./airport-select";
import { utcToAirportLocalInput } from "./airport-time";
import { checkFlightTimes } from "./flight-time-checks";
import { PLATFORM_CURRENCY, type FlightDetails, type UpdateScheduleBody } from "./flight-types";
import { LocalTimeHint } from "./local-time-hint";
import { useAirports } from "./use-reference-data";

const LOCAL_DATE_TIME = /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d$/;

const schema = z
  .object({
    departureAirport: z.string().min(1, "Choose the departure airport"),
    arrivalAirport: z.string().min(1, "Choose the arrival airport"),
    departureLocalDateTime: z.string().regex(LOCAL_DATE_TIME, "Enter the local departure date and time"),
    arrivalLocalDateTime: z.string().regex(LOCAL_DATE_TIME, "Enter the local arrival date and time"),
    cabins: z.array(
      z
        .object({
          price: z.number({ error: "Enter a price" }).positive("Price must be greater than 0"),
          totalSeats: z.number({ error: "Enter the number of seats" }).int("Use a whole number").min(1, "At least 1 seat"),
          occupied: z.number(),
        })
        .refine((c) => c.totalSeats >= c.occupied, {
          path: ["totalSeats"],
          message: "Seat capacity cannot be reduced below booked or held seats",
        }),
    ),
  })
  .refine((v) => v.departureAirport !== v.arrivalAirport, {
    path: ["arrivalAirport"],
    message: "Departure and arrival airports must be different",
  });
type Values = z.infer<typeof schema>;

interface Props {
  flight: FlightDetails;
  departureTimeZone: string;
  arrivalTimeZone: string;
  /** True once the flight has any booking: the backend then refuses airport changes. */
  hasBookings: boolean;
}

export function EditScheduleForm({ flight, departureTimeZone, arrivalTimeZone, hasBookings }: Props) {
  const router = useRouter();
  const { data: airports } = useAirports();
  const [formError, setFormError] = useState<string | null>(null);

  const initial: Values = {
    departureAirport: flight.departureAirport,
    arrivalAirport: flight.arrivalAirport,
    departureLocalDateTime: utcToAirportLocalInput(flight.departureTimeUtc, departureTimeZone),
    arrivalLocalDateTime: utcToAirportLocalInput(flight.arrivalTimeUtc, arrivalTimeZone),
    cabins: flight.cabins.map((c) => ({ price: c.price, totalSeats: c.totalSeats, occupied: c.totalSeats - c.availableSeats })),
  };

  const {
    register,
    control,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: initial });
  const { fields } = useFieldArray({ control, name: "cabins" });
  const [departureAirport, arrivalAirport, departureLocal, arrivalLocal] = useWatch({
    control,
    name: ["departureAirport", "arrivalAirport", "departureLocalDateTime", "arrivalLocalDateTime"],
  });

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    const body: UpdateScheduleBody = {};
    const depAirportChanged = values.departureAirport !== initial.departureAirport;
    const arrAirportChanged = values.arrivalAirport !== initial.arrivalAirport;
    const depTimeChanged = values.departureLocalDateTime !== initial.departureLocalDateTime;
    const arrTimeChanged = values.arrivalLocalDateTime !== initial.arrivalLocalDateTime;
    if (depAirportChanged) body.departureAirport = values.departureAirport;
    if (arrAirportChanged) body.arrivalAirport = values.arrivalAirport;
    // A changed airport needs its local time sent again, even if the clock value is the same.
    if (depAirportChanged || depTimeChanged) body.departureLocalDateTime = values.departureLocalDateTime;
    if (arrAirportChanged || arrTimeChanged) body.arrivalLocalDateTime = values.arrivalLocalDateTime;

    const cabinChanges = flight.cabins.flatMap((cabin, i) => {
      const next = values.cabins[i];
      const change: NonNullable<UpdateScheduleBody["cabins"]>[number] = { cabinClass: cabin.cabinClass };
      if (next.price !== cabin.price) change.price = next.price;
      if (next.totalSeats !== cabin.totalSeats) change.totalSeats = next.totalSeats;
      return change.price === undefined && change.totalSeats === undefined ? [] : [change];
    });
    if (cabinChanges.length) body.cabins = cabinChanges;

    if (Object.keys(body).length === 0) {
      setFormError("Nothing has changed.");
      return;
    }

    if (body.departureLocalDateTime || body.arrivalLocalDateTime) {
      const tz = (code: string) => airports?.find((a) => a.iataCode === code)?.timeZone;
      const depTz = tz(values.departureAirport);
      const arrTz = tz(values.arrivalAirport);
      if (depTz && arrTz) {
        const timeErrors = checkFlightTimes({
          departureLocal: values.departureLocalDateTime,
          arrivalLocal: values.arrivalLocalDateTime,
          departureTimeZone: depTz,
          arrivalTimeZone: arrTz,
        });
        if (timeErrors.departureLocal) setError("departureLocalDateTime", { message: timeErrors.departureLocal });
        if (timeErrors.arrivalLocal) setError("arrivalLocalDateTime", { message: timeErrors.arrivalLocal });
        if (timeErrors.departureLocal || timeErrors.arrivalLocal) return;
      }
    }

    try {
      await apiFetch(`/flights/${flight.id}/schedule`, { method: "PATCH", body });
      toast.success(
        body.departureLocalDateTime || body.arrivalLocalDateTime
          ? "Flight updated. Passengers with confirmed bookings are notified of the new times."
          : "Flight updated.",
      );
      reset(values);
      router.refresh();
    } catch (error) {
      setFormError(applyApiErrors(error, setError));
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-6">
      <Alert>
        <AlertDescription>
          Price changes apply to new bookings only; existing bookings keep the price they paid. Changing the times
          notifies every passenger with a confirmed booking.
        </AlertDescription>
      </Alert>
      <FormAlert message={formError} />

      <FieldGroup>
        <div className="grid gap-6 sm:grid-cols-2">
          <Field data-invalid={!!errors.departureAirport}>
            <FieldLabel htmlFor="edit-departureAirport">From</FieldLabel>
            <Controller
              name="departureAirport"
              control={control}
              render={({ field, fieldState }) => (
                <AirportSelect
                  id="edit-departureAirport"
                  value={field.value || null}
                  onChange={(code) => field.onChange(code ?? "")}
                  onBlur={field.onBlur}
                  disabled={hasBookings}
                  excludeCodes={[arrivalAirport]}
                  invalid={!!fieldState.error}
                />
              )}
            />
            <FieldError errors={[errors.departureAirport]} />
          </Field>
          <Field data-invalid={!!errors.arrivalAirport}>
            <FieldLabel htmlFor="edit-arrivalAirport">To</FieldLabel>
            <Controller
              name="arrivalAirport"
              control={control}
              render={({ field, fieldState }) => (
                <AirportSelect
                  id="edit-arrivalAirport"
                  value={field.value || null}
                  onChange={(code) => field.onChange(code ?? "")}
                  onBlur={field.onBlur}
                  disabled={hasBookings}
                  excludeCodes={[departureAirport]}
                  invalid={!!fieldState.error}
                />
              )}
            />
            <FieldError errors={[errors.arrivalAirport]} />
          </Field>
        </div>
        {hasBookings && (
          <FieldDescription>Airports are locked because this flight already has bookings.</FieldDescription>
        )}

        <div className="grid gap-6 sm:grid-cols-2">
          <Field data-invalid={!!errors.departureLocalDateTime}>
            <FieldLabel htmlFor="edit-departureLocalDateTime">Departure (local time)</FieldLabel>
            <Input id="edit-departureLocalDateTime" type="datetime-local" step={60}
              aria-invalid={!!errors.departureLocalDateTime} {...register("departureLocalDateTime")} />
            {errors.departureLocalDateTime ? (
              <FieldError errors={[errors.departureLocalDateTime]} />
            ) : (
              <LocalTimeHint iataCode={departureAirport} local={departureLocal} />
            )}
          </Field>
          <Field data-invalid={!!errors.arrivalLocalDateTime}>
            <FieldLabel htmlFor="edit-arrivalLocalDateTime">Arrival (local time)</FieldLabel>
            <Input id="edit-arrivalLocalDateTime" type="datetime-local" step={60}
              aria-invalid={!!errors.arrivalLocalDateTime} {...register("arrivalLocalDateTime")} />
            {errors.arrivalLocalDateTime ? (
              <FieldError errors={[errors.arrivalLocalDateTime]} />
            ) : (
              <LocalTimeHint iataCode={arrivalAirport} local={arrivalLocal} />
            )}
          </Field>
        </div>
      </FieldGroup>

      {fields.length > 0 && (
        <FieldSet>
          <FieldLegend>Cabin prices and seats</FieldLegend>
          {fields.map((field, index) => {
            const cabin = flight.cabins[index];
            const occupied = cabin.totalSeats - cabin.availableSeats;
            const e = errors.cabins?.[index];
            return (
              <div key={field.id} className="grid gap-4 rounded-lg border border-border p-4 sm:grid-cols-3 sm:items-start">
                <div className="space-y-1">
                  <p className="font-medium">{cabin.cabinClass}</p>
                  <p className="text-sm text-muted-foreground">{occupied} booked or held</p>
                </div>
                <Field data-invalid={!!e?.price}>
                  <FieldLabel htmlFor={`edit-cabin-${index}-price`}>Price per seat ({PLATFORM_CURRENCY})</FieldLabel>
                  <Input id={`edit-cabin-${index}-price`} type="number" min={0} step="0.01" inputMode="decimal"
                    aria-invalid={!!e?.price} {...register(`cabins.${index}.price`, { valueAsNumber: true })} />
                  <FieldError errors={[e?.price]} />
                </Field>
                <Field data-invalid={!!e?.totalSeats}>
                  <FieldLabel htmlFor={`edit-cabin-${index}-totalSeats`}>Seats</FieldLabel>
                  <Input id={`edit-cabin-${index}-totalSeats`} type="number" min={Math.max(1, occupied)} step={1}
                    inputMode="numeric" aria-invalid={!!e?.totalSeats}
                    {...register(`cabins.${index}.totalSeats`, { valueAsNumber: true })} />
                  {e?.totalSeats ? (
                    <FieldError errors={[e.totalSeats]} />
                  ) : (
                    <FieldDescription>At least {Math.max(1, occupied)}.</FieldDescription>
                  )}
                </Field>
              </div>
            );
          })}
        </FieldSet>
      )}

      <div className="flex flex-col-reverse gap-3 sm:flex-row">
        <Button type="button" variant="outline" disabled={!isDirty || isSubmitting} onClick={() => reset(initial)}>
          Undo changes
        </Button>
        <Button type="submit" disabled={!isDirty || isSubmitting}>
          {isSubmitting ? "Saving…" : "Save changes"}
        </Button>
      </div>
    </form>
  );
}
