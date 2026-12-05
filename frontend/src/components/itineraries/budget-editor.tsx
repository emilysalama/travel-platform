"use client";
// Daily budget entries (ITN-14) and transport costs between cities (ITN-16).
// After each change the server page is refreshed, so lists and the total always match the backend.
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { FormAlert } from "@/components/common/error-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { apiFetch } from "@/lib/api";
import { applyApiErrors } from "@/lib/api/form";

import { CurrencyOptions } from "./currency-options";
import { formatDate } from "./format";
import {
  AMOUNT_MESSAGE,
  AMOUNT_PATTERN,
  BUDGET_CATEGORIES,
  CURRENCY_MESSAGE,
  CURRENCY_PATTERN,
  categoryLabel,
  formatMoney,
} from "./money";
import type { BudgetEntry, DayView, TransportCost } from "./types";

type Body = Record<string, string | number | null>;

// ---------- Daily budget entries (ITN-14) ----------

type EntryValues = { category: string; description: string; amount: string; currency: string };

/** PATCH uses { clear: true } so an emptied description is removed instead of kept. */
function entryBody(values: EntryValues, { clear = false }: { clear?: boolean } = {}): Body {
  const body: Body = {
    category: values.category,
    amount: Number(values.amount),
    currency: values.currency.trim().toUpperCase(),
  };
  const description = values.description.trim();
  if (description) body.description = description;
  else if (clear) body.description = null;
  return body;
}

export function BudgetEntriesEditor({
  itineraryId,
  days,
  entries,
  defaultCurrency,
}: {
  itineraryId: string;
  days: DayView[];
  entries: BudgetEntry[];
  defaultCurrency: string;
}) {
  if (days.length === 0) {
    return <p className="text-sm text-muted-foreground">Add a day first, then plan its budget.</p>;
  }

  return (
    <ol className="space-y-4">
      {days.map((day) => (
        <li key={day._id}>
          <DayBudget
            itineraryId={itineraryId}
            day={day}
            entries={entries.filter((e) => e.day === day._id)}
            defaultCurrency={defaultCurrency}
          />
        </li>
      ))}
    </ol>
  );
}

function DayBudget({
  itineraryId,
  day,
  entries,
  defaultCurrency,
}: {
  itineraryId: string;
  day: DayView;
  entries: BudgetEntry[];
  defaultCurrency: string;
}) {
  const router = useRouter();
  const [adding, setAdding] = useState(false);

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          Day {day.dayNumber} · {day.city}
        </CardTitle>
        <CardDescription>{formatDate(day.date, true)}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {entries.length === 0 && !adding && (
          <p className="text-sm text-muted-foreground">No budget entries.</p>
        )}

        {entries.length > 0 && (
          <ul className="space-y-3">
            {entries.map((entry) => (
              <EntryRow key={entry._id} entry={entry} />
            ))}
          </ul>
        )}

        {adding ? (
          <EntryForm
            submitLabel="Add entry"
            defaultValues={{ category: "", description: "", amount: "", currency: defaultCurrency }}
            onCancel={() => setAdding(false)}
            onSubmit={async (values) => {
              await apiFetch(`/itineraries/${itineraryId}/days/${day._id}/budgets`, {
                method: "POST",
                body: entryBody(values),
              });
              toast.success("Budget entry added");
              setAdding(false);
              router.refresh();
            }}
          />
        ) : (
          <Button variant="outline" size="sm" onClick={() => setAdding(true)}>
            Add budget entry
          </Button>
        )}
      </CardContent>
    </Card>
  );
}

function EntryRow({ entry }: { entry: BudgetEntry }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);

  if (editing) {
    return (
      <li>
        <EntryForm
          submitLabel="Save changes"
          defaultValues={{
            category: entry.category,
            description: entry.description ?? "",
            amount: String(entry.amount),
            currency: entry.currency,
          }}
          onCancel={() => setEditing(false)}
          onSubmit={async (values) => {
            await apiFetch(`/budgets/${entry._id}`, {
              method: "PATCH",
              body: entryBody(values, { clear: true }),
            });
            toast.success("Budget entry updated");
            setEditing(false);
            router.refresh();
          }}
        />
      </li>
    );
  }

  return (
    <li className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="secondary">{categoryLabel(entry.category)}</Badge>
        {entry.description && <span className="text-sm">{entry.description}</span>}
      </div>
      <div className="flex items-center gap-2">
        <span className="font-medium tabular-nums">{formatMoney(entry.amount, entry.currency)}</span>
        <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
          Edit
        </Button>
        <ConfirmDialog
          trigger={
            <Button variant="destructive" size="sm">
              Delete
            </Button>
          }
          title="Delete this budget entry?"
          description={`${categoryLabel(entry.category)}, ${formatMoney(entry.amount, entry.currency)}. This can't be undone.`}
          confirmLabel="Delete entry"
          destructive
          onConfirm={async () => {
            await apiFetch(`/budgets/${entry._id}`, { method: "DELETE" });
            toast.success("Budget entry deleted");
            router.refresh();
          }}
        />
      </div>
    </li>
  );
}

function EntryForm({
  defaultValues,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  defaultValues: EntryValues;
  submitLabel: string;
  onSubmit: (values: EntryValues) => Promise<void>;
  onCancel: () => void;
}) {
  const uid = useId();
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<EntryValues>({ defaultValues });

  const submit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      await onSubmit(values);
    } catch (error) {
      setFormError(applyApiErrors(error, setError));
    }
  });

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <FormAlert message={formError} />

      <div className="grid gap-4 sm:grid-cols-2">
        <Controller
          name="category"
          control={control}
          rules={{ required: "Choose a category." }}
          render={({ field }) => (
            <Field data-invalid={!!errors.category}>
              <FieldLabel htmlFor={`${uid}-category`}>Category</FieldLabel>
              <Select value={field.value} onValueChange={field.onChange}>
                <SelectTrigger id={`${uid}-category`} aria-invalid={!!errors.category} className="w-full">
                  <SelectValue placeholder="Choose a category" />
                </SelectTrigger>
                <SelectContent>
                  {BUDGET_CATEGORIES.map((c) => (
                    <SelectItem key={c.value} value={c.value}>
                      {c.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FieldError errors={[errors.category]} />
            </Field>
          )}
        />

        <Field data-invalid={!!errors.description}>
          <FieldLabel htmlFor={`${uid}-description`}>Description (optional)</FieldLabel>
          <Input
            id={`${uid}-description`}
            placeholder="e.g. Dinner near the Colosseum"
            aria-invalid={!!errors.description}
            {...register("description", {
              maxLength: { value: 200, message: "At most 200 characters." },
            })}
          />
          <FieldError errors={[errors.description]} />
        </Field>

        <Field data-invalid={!!errors.amount}>
          <FieldLabel htmlFor={`${uid}-amount`}>Amount</FieldLabel>
          <Input
            id={`${uid}-amount`}
            type="number"
            inputMode="decimal"
            step="0.01"
            min="0"
            aria-invalid={!!errors.amount}
            {...register("amount", { validate: (v) => AMOUNT_PATTERN.test(v.trim()) || AMOUNT_MESSAGE })}
          />
          <FieldError errors={[errors.amount]} />
        </Field>

        <Field data-invalid={!!errors.currency}>
          <FieldLabel htmlFor={`${uid}-currency`}>Currency</FieldLabel>
          <Input
            id={`${uid}-currency`}
            list={`${uid}-currencies`}
            maxLength={3}
            autoComplete="off"
            className="uppercase"
            aria-invalid={!!errors.currency}
            {...register("currency", { validate: (v) => CURRENCY_PATTERN.test(v.trim()) || CURRENCY_MESSAGE })}
          />
          <CurrencyOptions id={`${uid}-currencies`} />
          <FieldError errors={[errors.currency]} />
        </Field>
      </div>

      <div className="flex gap-2">
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? "Saving…" : submitLabel}
        </Button>
        <Button type="button" variant="outline" onClick={onCancel} disabled={isSubmitting}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

// ---------- Transport costs between cities (ITN-16) ----------

type TransportValues = { fromCity: string; toCity: string; mode: string; amount: string; currency: string };

function transportBody(values: TransportValues, { clear = false }: { clear?: boolean } = {}): Body {
  const body: Body = {
    fromCity: values.fromCity.trim(),
    toCity: values.toCity.trim(),
    amount: Number(values.amount),
    currency: values.currency.trim().toUpperCase(),
  };
  const mode = values.mode.trim();
  if (mode) body.mode = mode;
  else if (clear) body.mode = null;
  return body;
}

export function TransportCostsEditor({
  itineraryId,
  costs,
  cities,
  defaultCurrency,
}: {
  itineraryId: string;
  costs: TransportCost[];
  /** The itinerary's cities, suggested in the From/To fields */
  cities: string[];
  defaultCurrency: string;
}) {
  const router = useRouter();
  const [adding, setAdding] = useState(false);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Transport between cities</CardTitle>
        <CardDescription>Trains, buses or flights from one city to the next.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {costs.length === 0 && !adding && (
          <p className="text-sm text-muted-foreground">No transport costs yet.</p>
        )}

        {costs.length > 0 && (
          <ul className="space-y-3">
            {costs.map((cost) => (
              <TransportRow key={cost._id} cost={cost} cities={cities} />
            ))}
          </ul>
        )}

        {adding ? (
          <TransportForm
            submitLabel="Add transport cost"
            cities={cities}
            defaultValues={{ fromCity: "", toCity: "", mode: "", amount: "", currency: defaultCurrency }}
            onCancel={() => setAdding(false)}
            onSubmit={async (values) => {
              await apiFetch(`/itineraries/${itineraryId}/transport-costs`, {
                method: "POST",
                body: transportBody(values),
              });
              toast.success("Transport cost added");
              setAdding(false);
              router.refresh();
            }}
          />
        ) : (
          <Button variant="outline" size="sm" onClick={() => setAdding(true)}>
            Add transport cost
          </Button>
        )}
      </CardContent>
    </Card>
  );
}

function TransportRow({ cost, cities }: { cost: TransportCost; cities: string[] }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);

  if (editing) {
    return (
      <li>
        <TransportForm
          submitLabel="Save changes"
          cities={cities}
          defaultValues={{
            fromCity: cost.fromCity,
            toCity: cost.toCity,
            mode: cost.mode ?? "",
            amount: String(cost.amount),
            currency: cost.currency,
          }}
          onCancel={() => setEditing(false)}
          onSubmit={async (values) => {
            await apiFetch(`/transport-costs/${cost._id}`, {
              method: "PATCH",
              body: transportBody(values, { clear: true }),
            });
            toast.success("Transport cost updated");
            setEditing(false);
            router.refresh();
          }}
        />
      </li>
    );
  }

  return (
    <li className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium">
          {cost.fromCity} → {cost.toCity}
        </span>
        {cost.mode && <Badge variant="secondary">{cost.mode}</Badge>}
      </div>
      <div className="flex items-center gap-2">
        <span className="font-medium tabular-nums">{formatMoney(cost.amount, cost.currency)}</span>
        <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
          Edit
        </Button>
        <ConfirmDialog
          trigger={
            <Button variant="destructive" size="sm">
              Delete
            </Button>
          }
          title="Delete this transport cost?"
          description={`${cost.fromCity} → ${cost.toCity}, ${formatMoney(cost.amount, cost.currency)}. This can't be undone.`}
          confirmLabel="Delete transport cost"
          destructive
          onConfirm={async () => {
            await apiFetch(`/transport-costs/${cost._id}`, { method: "DELETE" });
            toast.success("Transport cost deleted");
            router.refresh();
          }}
        />
      </div>
    </li>
  );
}

function TransportForm({
  defaultValues,
  cities,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  defaultValues: TransportValues;
  cities: string[];
  submitLabel: string;
  onSubmit: (values: TransportValues) => Promise<void>;
  onCancel: () => void;
}) {
  const uid = useId();
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<TransportValues>({ defaultValues });

  const submit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      await onSubmit(values);
    } catch (error) {
      setFormError(applyApiErrors(error, setError));
    }
  });

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <FormAlert message={formError} />
      <datalist id={`${uid}-cities`}>
        {cities.map((city) => (
          <option key={city} value={city} />
        ))}
      </datalist>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field data-invalid={!!errors.fromCity}>
          <FieldLabel htmlFor={`${uid}-from`}>From</FieldLabel>
          <Input
            id={`${uid}-from`}
            list={`${uid}-cities`}
            placeholder="e.g. Rome"
            aria-invalid={!!errors.fromCity}
            {...register("fromCity", { validate: (v) => v.trim() !== "" || "Enter the city you leave from." })}
          />
          <FieldError errors={[errors.fromCity]} />
        </Field>

        <Field data-invalid={!!errors.toCity}>
          <FieldLabel htmlFor={`${uid}-to`}>To</FieldLabel>
          <Input
            id={`${uid}-to`}
            list={`${uid}-cities`}
            placeholder="e.g. Florence"
            aria-invalid={!!errors.toCity}
            {...register("toCity", {
              validate: (v) => {
                if (v.trim() === "") return "Enter the city you travel to.";
                return (
                  v.trim().toLowerCase() !== getValues("fromCity").trim().toLowerCase() ||
                  "From and To must be different cities."
                );
              },
            })}
          />
          <FieldError errors={[errors.toCity]} />
        </Field>

        <Field data-invalid={!!errors.mode}>
          <FieldLabel htmlFor={`${uid}-mode`}>Mode (optional)</FieldLabel>
          <Input
            id={`${uid}-mode`}
            placeholder="e.g. train"
            aria-invalid={!!errors.mode}
            {...register("mode", { maxLength: { value: 50, message: "At most 50 characters." } })}
          />
          <FieldError errors={[errors.mode]} />
        </Field>

        <div className="grid grid-cols-2 gap-4">
          <Field data-invalid={!!errors.amount}>
            <FieldLabel htmlFor={`${uid}-amount`}>Amount</FieldLabel>
            <Input
              id={`${uid}-amount`}
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0"
              aria-invalid={!!errors.amount}
              {...register("amount", { validate: (v) => AMOUNT_PATTERN.test(v.trim()) || AMOUNT_MESSAGE })}
            />
            <FieldError errors={[errors.amount]} />
          </Field>

          <Field data-invalid={!!errors.currency}>
            <FieldLabel htmlFor={`${uid}-currency`}>Currency</FieldLabel>
            <Input
              id={`${uid}-currency`}
              list={`${uid}-currencies`}
              maxLength={3}
              autoComplete="off"
              className="uppercase"
              aria-invalid={!!errors.currency}
              {...register("currency", { validate: (v) => CURRENCY_PATTERN.test(v.trim()) || CURRENCY_MESSAGE })}
            />
            <CurrencyOptions id={`${uid}-currencies`} />
            <FieldError errors={[errors.currency]} />
          </Field>
        </div>
      </div>

      <div className="flex gap-2">
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? "Saving…" : submitLabel}
        </Button>
        <Button type="button" variant="outline" onClick={onCancel} disabled={isSubmitting}>
          Cancel
        </Button>
      </div>
    </form>
  );
}