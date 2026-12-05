"use client";
// FLT-04 cabin setup (Member 2, Halla). PATCH /api/flights/:id/cabins takes the whole list once:
// after that the backend answers 409, and prices and seat counts are changed through
// "Edit schedule" (FLT-05). Each class may appear only once, so used classes are hidden.
import { zodResolver } from "@hookform/resolvers/zod";
import { PlusIcon, Trash2Icon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useFieldArray, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { FormAlert } from "@/components/common/error-state";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { apiFetch, applyApiErrors } from "@/lib/api";
import { CABIN_CLASSES, PLATFORM_CURRENCY, type CabinClass, type SetCabinsBody } from "./flight-types";

const whole = (label: string, min: number, minMessage: string) =>
  z.number({ error: `Enter ${label}` }).int(`Use a whole number for ${label}`).min(min, minMessage);

const schema = z.object({
  cabins: z
    .array(
      z.object({
        cabinClass: z.enum(CABIN_CLASSES as [CabinClass, ...CabinClass[]]),
        price: z.number({ error: "Enter a price" }).positive("Price must be greater than 0"),
        totalSeats: whole("the number of seats", 1, "A cabin needs at least 1 seat"),
        freeBaggageCount: whole("the free bag count", 0, "Free bags cannot be negative"),
        baggageMaxWeightKg: z.number({ error: "Enter the maximum weight" }).min(0, "Weight cannot be negative"),
      }),
    )
    .min(1, "Add at least one cabin"),
});
type Values = z.infer<typeof schema>;

const emptyCabin = (cabinClass: CabinClass) => ({
  cabinClass,
  price: Number.NaN,
  totalSeats: Number.NaN,
  freeBaggageCount: 1,
  baggageMaxWeightKg: 23,
});

export function CabinsSetupForm({ flightId }: { flightId: string }) {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { cabins: [emptyCabin("Economy")] } });
  const { fields, append, remove } = useFieldArray({ control, name: "cabins" });
  const rows = useWatch({ control, name: "cabins" });
  const unused = CABIN_CLASSES.filter((c) => !rows?.some((row) => row.cabinClass === c));
  const [nextClass, setNextClass] = useState<CabinClass | "">("");

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    const body: SetCabinsBody = { cabins: values.cabins };
    try {
      await apiFetch(`/flights/${flightId}/cabins`, { method: "PATCH", body });
      toast.success("Cabins saved.");
      router.refresh();
    } catch (error) {
      setFormError(applyApiErrors(error, setError));
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-6">
      <FormAlert message={formError ?? errors.cabins?.root?.message ?? errors.cabins?.message} />
      {fields.map((field, index) => {
        const e = errors.cabins?.[index];
        const id = (name: string) => `cabins-${index}-${name}`;
        return (
          <FieldSet key={field.id} className="rounded-lg border border-border p-4">
            <div className="flex items-center justify-between gap-2">
              <FieldLegend>{field.cabinClass}</FieldLegend>
              {fields.length > 1 && (
                <Button type="button" variant="ghost" size="sm" onClick={() => remove(index)}>
                  <Trash2Icon />
                  Remove
                </Button>
              )}
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Field data-invalid={!!e?.price}>
                <FieldLabel htmlFor={id("price")}>Price per seat ({PLATFORM_CURRENCY})</FieldLabel>
                <Input id={id("price")} type="number" min={0} step="0.01" inputMode="decimal" aria-invalid={!!e?.price}
                  {...register(`cabins.${index}.price`, { valueAsNumber: true })} />
                <FieldError errors={[e?.price]} />
              </Field>
              <Field data-invalid={!!e?.totalSeats}>
                <FieldLabel htmlFor={id("totalSeats")}>Seats</FieldLabel>
                <Input id={id("totalSeats")} type="number" min={1} step={1} inputMode="numeric" aria-invalid={!!e?.totalSeats}
                  {...register(`cabins.${index}.totalSeats`, { valueAsNumber: true })} />
                <FieldError errors={[e?.totalSeats]} />
              </Field>
              <Field data-invalid={!!e?.freeBaggageCount}>
                <FieldLabel htmlFor={id("freeBaggageCount")}>Free bags</FieldLabel>
                <Input id={id("freeBaggageCount")} type="number" min={0} step={1} inputMode="numeric" aria-invalid={!!e?.freeBaggageCount}
                  {...register(`cabins.${index}.freeBaggageCount`, { valueAsNumber: true })} />
                <FieldError errors={[e?.freeBaggageCount]} />
              </Field>
              <Field data-invalid={!!e?.baggageMaxWeightKg}>
                <FieldLabel htmlFor={id("baggageMaxWeightKg")}>Max kg per bag</FieldLabel>
                <Input id={id("baggageMaxWeightKg")} type="number" min={0} step="0.5" inputMode="decimal" aria-invalid={!!e?.baggageMaxWeightKg}
                  {...register(`cabins.${index}.baggageMaxWeightKg`, { valueAsNumber: true })} />
                <FieldError errors={[e?.baggageMaxWeightKg]} />
              </Field>
            </div>
          </FieldSet>
        );
      })}

      {unused.length > 0 && (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <Select value={nextClass} onValueChange={(v) => setNextClass(v as CabinClass)}>
            <SelectTrigger className="w-full sm:w-56" aria-label="Cabin class to add">
              <SelectValue placeholder="Choose a cabin class" />
            </SelectTrigger>
            <SelectContent>
              {unused.map((c) => (
                <SelectItem key={c} value={c}>
                  {c}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            type="button"
            variant="outline"
            disabled={!nextClass || !unused.includes(nextClass)}
            onClick={() => {
              if (nextClass) append(emptyCabin(nextClass));
              setNextClass("");
            }}
          >
            <PlusIcon />
            Add cabin
          </Button>
        </div>
      )}

      <p className="text-sm text-muted-foreground">
        Cabins are set up once. Afterwards you can change prices and seat counts in Edit schedule, but not add or
        remove classes.
      </p>
      <Button type="submit" disabled={isSubmitting}>
        {isSubmitting ? "Saving…" : "Save cabins"}
      </Button>
    </form>
  );
}
