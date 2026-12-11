"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useFieldArray, useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { PlusIcon, Trash2Icon } from "lucide-react";

import { formatLocalStamp } from "@/components/airline/airport-time";
import { FormAlert } from "@/components/common/error-state";
import { formatMoney } from "@/components/payments/money";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Field,
  FieldError,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Spinner } from "@/components/ui/spinner";
import { apiFetch } from "@/lib/api/client";
import { applyApiErrors } from "@/lib/api/form";
import type {
  BookingSummaryResponse,
  CabinClass,
  FlightBookingResponse,
  FlightResultItem,
  PassengerType,
} from "./types";

function computeAge(dobStr: string, refDateStr: string): number {
  const dob = new Date(dobStr);
  const ref = new Date(refDateStr);
  let age = ref.getUTCFullYear() - dob.getUTCFullYear();
  const m = ref.getUTCMonth() - dob.getUTCMonth();
  if (m < 0 || (m === 0 && ref.getUTCDate() < dob.getUTCDate())) {
    age--;
  }
  return age;
}

function buildSchema(departureUtc: string, maxExtraBags: number, maxWeightKg: number) {
  const passengerSchema = z
    .object({
      fullName: z.string().trim().min(2, "Full name is required"),
      dateOfBirth: z.string().min(1, "Date of birth is required"),
      passportNumber: z.string().trim().min(3, "Passport/ID number is required"),
      type: z.enum(["adult", "child", "infant"]),
      extraBags: z.coerce
        .number()
        .int()
        .min(0, "Cannot be negative")
        .max(maxExtraBags, `Maximum ${maxExtraBags} extra bag(s)`),
      extraBaggageWeightsKg: z.array(
        z.coerce
          .number()
          .positive("Weight must be > 0")
          .max(maxWeightKg, `Max ${maxWeightKg} kg per bag`),
      ),
    })
    .superRefine((val, ctx) => {
      if (val.dateOfBirth) {
        const age = computeAge(val.dateOfBirth, departureUtc);
        if (val.type === "adult" && age < 12) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["dateOfBirth"],
            message: "Adult passenger must be 12 or older",
          });
        } else if (val.type === "child" && (age < 2 || age > 11)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["dateOfBirth"],
            message: "Child passenger must be 2–11 years old",
          });
        } else if (val.type === "infant" && (age < 0 || age >= 2)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["dateOfBirth"],
            message: "Infant passenger must be under 2 years old",
          });
        }
      }
      if (val.extraBags > 0 && val.extraBaggageWeightsKg.length !== val.extraBags) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["extraBags"],
          message: "Specify weight for each extra bag",
        });
      }
    });

  return z
    .object({
      passengers: z.array(passengerSchema).min(1, "At least one passenger is required"),
    })
    .superRefine((data, ctx) => {
      const adults = data.passengers.filter((p) => p.type === "adult").length;
      const infants = data.passengers.filter((p) => p.type === "infant").length;
      if (adults < 1) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["passengers"],
          message: "At least one adult passenger is required.",
        });
      }
      if (infants > adults) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["passengers"],
          message: "Number of infants cannot exceed number of adults.",
        });
      }
    });
}

type FormValues = {
  passengers: {
    fullName: string;
    dateOfBirth: string;
    passportNumber: string;
    type: PassengerType;
    extraBags: number;
    extraBaggageWeightsKg: number[];
  }[];
};

function makeDefaultPassengers(
  adults: number,
  childrenCount: number,
  infants: number,
): FormValues["passengers"] {
  const list: FormValues["passengers"] = [];
  for (let i = 0; i < adults; i++) {
    list.push({
      fullName: "",
      dateOfBirth: "",
      passportNumber: "",
      type: "adult",
      extraBags: 0,
      extraBaggageWeightsKg: [],
    });
  }
  for (let i = 0; i < childrenCount; i++) {
    list.push({
      fullName: "",
      dateOfBirth: "",
      passportNumber: "",
      type: "child",
      extraBags: 0,
      extraBaggageWeightsKg: [],
    });
  }
  for (let i = 0; i < infants; i++) {
    list.push({
      fullName: "",
      dateOfBirth: "",
      passportNumber: "",
      type: "infant",
      extraBags: 0,
      extraBaggageWeightsKg: [],
    });
  }
  return list;
}

export function FlightBookingFlow({
  outboundFlight,
  returnFlight,
  cabinClass,
  initialAdults,
  initialChildren,
  initialInfants,
}: {
  outboundFlight: FlightResultItem;
  returnFlight?: FlightResultItem | null;
  cabinClass: CabinClass;
  initialAdults: number;
  initialChildren: number;
  initialInfants: number;
}) {
  const router = useRouter();
  const outboundCabin = outboundFlight.cabins.find((c) => c.cabinClass === cabinClass);
  const maxExtraBags = outboundFlight.maxExtraBagsPerPassenger ?? 0;
  const maxWeightKg = outboundCabin?.baggageMaxWeightKg ?? 23;

  const schema = buildSchema(outboundFlight.departureTimeUtc, maxExtraBags, maxWeightKg);

  const form = useForm<FormValues>({
    resolver: zodResolver(schema) as never,
    defaultValues: {
      passengers: makeDefaultPassengers(initialAdults, initialChildren, initialInfants),
    },
  });

  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: "passengers",
  });

  const [formError, setFormError] = useState<string | null>(null);
  const [summary, setSummary] = useState<BookingSummaryResponse | null>(null);
  const [submittedPayload, setSubmittedPayload] = useState<FormValues | null>(null);
  const [holding, setHolding] = useState(false);

  async function onComputeSummary(values: FormValues) {
    setFormError(null);
    const payload = {
      flightId: outboundFlight.id,
      ...(returnFlight ? { returnFlightId: returnFlight.id } : {}),
      cabinClass,
      passengers: values.passengers.map((p) => ({
        fullName: p.fullName.trim(),
        dateOfBirth: p.dateOfBirth,
        passportNumber: p.passportNumber.trim(),
        type: p.type,
        extraBags: p.extraBags,
        extraBaggageWeightsKg:
          p.extraBags > 0 ? p.extraBaggageWeightsKg.slice(0, p.extraBags) : undefined,
      })),
    };

    try {
      const res = await apiFetch<BookingSummaryResponse>("/flight-bookings", {
        method: "POST",
        body: payload,
      });
      setSummary(res);
      setSubmittedPayload(values);
    } catch (err) {
      setFormError(applyApiErrors(err, form.setError));
    }
  }

  async function onHoldAndPay() {
    if (!submittedPayload) return;
    setFormError(null);
    setHolding(true);
    try {
      const booking = await apiFetch<FlightBookingResponse>("/flight-bookings/hold", {
        method: "POST",
        body: {
          flightId: outboundFlight.id,
          ...(returnFlight ? { returnFlightId: returnFlight.id } : {}),
          cabinClass,
          passengers: submittedPayload.passengers.map((p) => ({
            fullName: p.fullName.trim(),
            dateOfBirth: p.dateOfBirth,
            passportNumber: p.passportNumber.trim(),
            type: p.type,
            extraBags: p.extraBags,
            extraBaggageWeightsKg:
              p.extraBags > 0
                ? p.extraBaggageWeightsKg.slice(0, p.extraBags)
                : undefined,
          })),
        },
      });
      toast.success("Seats held for 10 minutes. Redirecting to checkout…");
      router.push(`/checkout/flight/${booking.id}`);
    } catch (err) {
      setHolding(false);
      setFormError(applyApiErrors(err, form.setError));
    }
  }

  function updateExtraBags(index: number, count: number) {
    const safeCount = Math.max(0, Math.min(maxExtraBags, count));
    form.setValue(`passengers.${index}.extraBags`, safeCount);
    const current = form.getValues(`passengers.${index}.extraBaggageWeightsKg`) ?? [];
    const next = Array.from({ length: safeCount }, (_, i) => current[i] ?? maxWeightKg);
    form.setValue(`passengers.${index}.extraBaggageWeightsKg`, next);
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Selected Flight(s) · {cabinClass}</CardTitle>
          <CardDescription>
            {outboundFlight.airlineName} {outboundFlight.flightNumber}:{" "}
            {outboundFlight.departureAirport} ({formatLocalStamp(outboundFlight.departureTimeLocal)}) →{" "}
            {outboundFlight.arrivalAirport} ({formatLocalStamp(outboundFlight.arrivalTimeLocal)})
            {returnFlight && (
              <>
                <br />
                Return: {returnFlight.airlineName} {returnFlight.flightNumber}:{" "}
                {returnFlight.departureAirport} ({formatLocalStamp(returnFlight.departureTimeLocal)}) →{" "}
                {returnFlight.arrivalAirport} ({formatLocalStamp(returnFlight.arrivalTimeLocal)})
              </>
            )}
          </CardDescription>
        </CardHeader>
      </Card>

      <FormAlert message={formError ?? form.formState.errors.passengers?.message} />

      {summary ? (
        <Card>
          <CardHeader>
            <CardTitle>Booking Summary</CardTitle>
            <CardDescription>
              Review passengers, baggage, and total price before holding seats for 10 minutes.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <h3 className="text-sm font-semibold">Passengers</h3>
              <ul className="space-y-1.5 text-sm">
                {summary.passengers.map((p, idx) => (
                  <li key={idx} className="flex flex-wrap items-center justify-between gap-2 rounded border p-2.5">
                    <div>
                      <span className="font-medium">{p.fullName}</span>{" "}
                      <Badge variant="outline" className="ml-1 capitalize">
                        {p.type}
                      </Badge>
                      <span className="ml-2 text-xs text-muted-foreground">
                        Passport/ID: {p.passportNumber}
                      </span>
                    </div>
                    <span className="text-xs text-muted-foreground">
                      Extra bags: {p.extraBags} ({formatMoney(p.extraBaggageFee, summary.currency)})
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <Separator />

            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Seats reserved</span>
                <span>{summary.totalSeats}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Fare subtotal</span>
                <span>{formatMoney(summary.fareTotal, summary.currency)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Extra baggage subtotal</span>
                <span>{formatMoney(summary.baggageTotal, summary.currency)}</span>
              </div>
              <Separator className="my-2" />
              <div className="flex justify-between text-base font-semibold">
                <span>Total</span>
                <span>{formatMoney(summary.totalAmount, summary.currency)}</span>
              </div>
            </div>
          </CardContent>
          <CardFooter className="justify-between gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={holding}
              onClick={() => setSummary(null)}
            >
              Back to edit passengers
            </Button>
            <Button type="button" disabled={holding} onClick={onHoldAndPay}>
              {holding && <Spinner />}
              Hold seats &amp; proceed to payment
            </Button>
          </CardFooter>
        </Card>
      ) : (
        <form onSubmit={form.handleSubmit(onComputeSummary)} className="space-y-6">
          {fields.map((field, index) => {
            const pErrors = form.formState.errors.passengers?.[index];
            const extraBagsCount = form.watch(`passengers.${index}.extraBags`) ?? 0;

            return (
              <Card key={field.id}>
                <CardHeader className="flex flex-row items-center justify-between space-y-0">
                  <CardTitle className="text-base">Passenger {index + 1}</CardTitle>
                  {fields.length > 1 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => remove(index)}
                    >
                      <Trash2Icon className="mr-1 size-4" />
                      Remove
                    </Button>
                  )}
                </CardHeader>

                <CardContent className="grid gap-4 sm:grid-cols-2">
                  <Field data-invalid={Boolean(pErrors?.fullName)}>
                    <FieldLabel>Full name (as on passport/ID)</FieldLabel>
                    <Input {...form.register(`passengers.${index}.fullName`)} />
                    <FieldError errors={[pErrors?.fullName]} />
                  </Field>

                  <Field data-invalid={Boolean(pErrors?.type)}>
                    <FieldLabel>Passenger type</FieldLabel>
                    <Select
                      value={form.watch(`passengers.${index}.type`)}
                      onValueChange={(v) =>
                        form.setValue(`passengers.${index}.type`, v as PassengerType)
                      }
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="adult">Adult (12+)</SelectItem>
                        <SelectItem value="child">Child (2–11)</SelectItem>
                        <SelectItem value="infant">Infant (&lt;2, 10% fare)</SelectItem>
                      </SelectContent>
                    </Select>
                    <FieldError errors={[pErrors?.type]} />
                  </Field>

                  <Field data-invalid={Boolean(pErrors?.dateOfBirth)}>
                    <FieldLabel>Date of birth</FieldLabel>
                    <Input type="date" {...form.register(`passengers.${index}.dateOfBirth`)} />
                    <FieldError errors={[pErrors?.dateOfBirth]} />
                  </Field>

                  <Field data-invalid={Boolean(pErrors?.passportNumber)}>
                    <FieldLabel>Passport / National ID</FieldLabel>
                    <Input {...form.register(`passengers.${index}.passportNumber`)} />
                    <FieldError errors={[pErrors?.passportNumber]} />
                  </Field>

                  {maxExtraBags > 0 && (
                    <div className="space-y-3 sm:col-span-2">
                      <Field data-invalid={Boolean(pErrors?.extraBags)}>
                        <FieldLabel>
                          Extra bags ({formatMoney(outboundFlight.extraBagPrice)}/bag, max{" "}
                          {maxExtraBags}, up to {maxWeightKg} kg each)
                        </FieldLabel>
                        <Input
                          type="number"
                          min={0}
                          max={maxExtraBags}
                          value={extraBagsCount}
                          onChange={(e) => updateExtraBags(index, Number(e.target.value) || 0)}
                        />
                        <FieldError errors={[pErrors?.extraBags]} />
                      </Field>

                      {extraBagsCount > 0 && (
                        <div className="grid gap-3 sm:grid-cols-3">
                          {Array.from({ length: extraBagsCount }, (_, bagIdx) => (
                            <Field
                              key={bagIdx}
                              data-invalid={Boolean(pErrors?.extraBaggageWeightsKg?.[bagIdx])}
                            >
                              <FieldLabel>Bag {bagIdx + 1} weight (kg)</FieldLabel>
                              <Input
                                type="number"
                                min={1}
                                max={maxWeightKg}
                                {...form.register(
                                  `passengers.${index}.extraBaggageWeightsKg.${bagIdx}`,
                                )}
                              />
                              <FieldError errors={[pErrors?.extraBaggageWeightsKg?.[bagIdx]]} />
                            </Field>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <Button
              type="button"
              variant="outline"
              onClick={() =>
                append({
                  fullName: "",
                  dateOfBirth: "",
                  passportNumber: "",
                  type: "adult",
                  extraBags: 0,
                  extraBaggageWeightsKg: [],
                })
              }
            >
              <PlusIcon className="mr-1 size-4" />
              Add passenger
            </Button>

            <Button type="submit" disabled={form.formState.isSubmitting}>
              {form.formState.isSubmitting && <Spinner />}
              Review booking summary
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
