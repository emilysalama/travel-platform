"use client";
// Total budget converted to one currency (ITN-18).
// Re-fetched automatically when the entries change (the `signature` prop) or the currency changes.
import { useQuery } from "@tanstack/react-query";
import { useId, useState, type FormEvent } from "react";

import { FormAlert } from "@/components/common/error-state";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { apiFetch } from "@/lib/api";

import { CurrencyOptions } from "./currency-options";
import { CURRENCY_MESSAGE, CURRENCY_PATTERN, formatMoney } from "./money";
import type { BudgetSummary } from "./types";

export function BudgetSummaryCard({
  itineraryId,
  defaultCurrency,
  signature,
  isEmpty,
}: {
  itineraryId: string;
  defaultCurrency: string;
  /** Changes whenever an entry or transport cost changes, so the total is fetched again */
  signature: string;
  isEmpty: boolean;
}) {
  const uid = useId();
  const [draft, setDraft] = useState(defaultCurrency);
  const [currency, setCurrency] = useState(defaultCurrency);
  const [inputError, setInputError] = useState<string | null>(null);

  const summary = useQuery({
    queryKey: ["itinerary-budget-summary", itineraryId, currency, signature],
    queryFn: () =>
      apiFetch<BudgetSummary>(`/itineraries/${itineraryId}/budgets/summary`, { query: { currency } }),
    enabled: !isEmpty,
    retry: false,
  });

  function convert(event: FormEvent) {
    event.preventDefault();
    const code = draft.trim().toUpperCase();
    if (!CURRENCY_PATTERN.test(code)) {
      setInputError(CURRENCY_MESSAGE);
      return;
    }
    setInputError(null);
    setDraft(code);
    setCurrency(code);
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Total budget</CardTitle>
        <CardDescription>
          All budget entries and transport costs, converted to one currency with current exchange rates.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <form onSubmit={convert} noValidate className="flex flex-wrap items-start gap-2">
          <Field data-invalid={!!inputError} className="w-44">
            <FieldLabel htmlFor={`${uid}-currency`}>Show in</FieldLabel>
            <Input
              id={`${uid}-currency`}
              list={`${uid}-currencies`}
              maxLength={3}
              autoComplete="off"
              className="uppercase"
              value={draft}
              aria-invalid={!!inputError}
              onChange={(e) => setDraft(e.target.value)}
            />
            <CurrencyOptions id={`${uid}-currencies`} />
            <FieldError errors={[{ message: inputError ?? undefined }]} />
          </Field>
          <Button type="submit" variant="outline" className="sm:mt-6">
            Convert
          </Button>
        </form>

        {isEmpty ? (
          <p className="text-sm text-muted-foreground">
            Add budget entries or transport costs to see the total.
          </p>
        ) : summary.isPending ? (
          <div className="space-y-2">
            <Skeleton className="h-9 w-40" />
            <Skeleton className="h-4 w-64" />
          </div>
        ) : summary.isError ? (
          <FormAlert
            message={summary.error instanceof Error ? summary.error.message : "Could not convert the budget."}
          />
        ) : (
          <SummaryResult data={summary.data} />
        )}
      </CardContent>
    </Card>
  );
}

function SummaryResult({ data }: { data: BudgetSummary }) {
  return (
    <div className="space-y-4">
      <p className="text-3xl font-semibold tabular-nums">{formatMoney(data.total, data.currency)}</p>

      <dl className="grid gap-2 text-sm sm:grid-cols-3">
        <div>
          <dt className="text-muted-foreground">Daily budgets</dt>
          <dd className="tabular-nums">{formatMoney(data.budgetEntriesTotal, data.currency)}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Transport between cities</dt>
          <dd className="tabular-nums">{formatMoney(data.transportCostsTotal, data.currency)}</dd>
        </div>
        {data.linkedBookingsTotal !== undefined && data.linkedBookingsTotal > 0 && (
          <div>
            <dt className="text-muted-foreground">Linked bookings</dt>
            <dd className="tabular-nums">{formatMoney(data.linkedBookingsTotal, data.currency)}</dd>
          </div>
        )}
      </dl>

      {data.breakdown.length > 0 ? (
        <div className="space-y-1 text-sm">
          <p className="font-medium">Converted from other currencies</p>
          <ul className="space-y-1 text-muted-foreground">
            {data.breakdown.map((item) => (
              <li key={item.originalCurrency} className="tabular-nums">
                {formatMoney(item.originalTotal, item.originalCurrency)} →{" "}
                {formatMoney(item.convertedTotal, data.currency)} (1 {data.currency} = {item.exchangeRate}{" "}
                {item.originalCurrency})
              </li>
            ))}
          </ul>
          {data.exchangeRateDate && (
            <p className="text-xs text-muted-foreground">Exchange rates from {data.exchangeRateDate}.</p>
          )}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          Everything is already in {data.currency}, so no conversion was needed.
        </p>
      )}
    </div>
  );
}