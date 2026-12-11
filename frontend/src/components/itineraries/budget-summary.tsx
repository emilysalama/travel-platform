"use client";
// Total budget converted to one currency (ITN-14, ITN-09, ITN-18), by category, by day and by city.
// The first load sends no currency, so the backend uses the traveler's preferred currency (EGP for
// visitors). Re-fetched when the costs change (the `signature` prop) or another currency is chosen.
// Also used read-only on the public itinerary page (ITN-21) with the public endpoint.
import { useQuery } from "@tanstack/react-query";
import { useId, useState } from "react";

import { FormAlert } from "@/components/common/error-state";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useCurrencies } from "@/components/airline/use-reference-data";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { apiFetch } from "@/lib/api";

import { formatDate } from "./format";
import { formatMoney } from "./money";
import { NATIVE_SELECT_CLASS } from "./reference-selects";
import type { BudgetSummary, SummaryCategory } from "./types";

const CATEGORY_LABELS: Record<SummaryCategory, string> = {
  food: "Food",
  accommodation: "Accommodation",
  local_transport: "Local transport",
  activities: "Activities",
  intercity_transport: "Transport between cities",
  linked_bookings: "Linked bookings",
};
const CATEGORY_ORDER = Object.keys(CATEGORY_LABELS) as SummaryCategory[];

export function BudgetSummaryCard({
  itineraryId,
  signature = "",
  isEmpty = false,
  isPublic = false,
}: {
  itineraryId: string;
  /** Changes whenever a cost changes, so the total is fetched again */
  signature?: string;
  isEmpty?: boolean;
  /** Read-only budget of a public itinerary (no linked bookings) */
  isPublic?: boolean;
}) {
  const uid = useId();
  /** null = let the backend choose (preferred currency, else EGP) */
  const [currency, setCurrency] = useState<string | null>(null);
  const currencies = useCurrencies();

  const path = isPublic
    ? `/itineraries/public/${itineraryId}/budget-summary`
    : `/itineraries/${itineraryId}/budgets/summary`;

  const summary = useQuery({
    queryKey: ["itinerary-budget-summary", isPublic, itineraryId, currency, signature],
    queryFn: () => apiFetch<BudgetSummary>(path, currency ? { query: { currency } } : {}),
    enabled: !isEmpty,
    retry: false,
    // Keep showing the old total while another currency loads
    placeholderData: (previous) => previous,
  });

  const shown = currency ?? summary.data?.currency ?? "";
  const options = [...new Set([...(currencies.data ?? []), ...(shown ? [shown] : [])])].sort();

  return (
    <Card>
      <CardHeader>
        <CardTitle>{isPublic ? "Budget" : "Total budget"}</CardTitle>
        <CardDescription>
          {isPublic
            ? "Planned costs of this itinerary, converted to one currency with current exchange rates."
            : "Budget entries, activity costs, transport and linked bookings, converted to one currency with current exchange rates."}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {!isEmpty && (
          <div className="w-44 space-y-2 print:hidden">
            <Label htmlFor={`${uid}-currency`}>Show in</Label>
            <select
              id={`${uid}-currency`}
              className={NATIVE_SELECT_CLASS}
              value={shown}
              disabled={!shown}
              onChange={(e) => setCurrency(e.target.value)}
            >
              {!shown && <option value="">Loading…</option>}
              {options.map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </select>
          </div>
        )}

        {isEmpty ? (
          <p className="text-sm text-muted-foreground">
            Add budget entries, activity costs or transport costs to see the total.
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

/** 54.24 for normal rates, more digits for very small ones (e.g. 0.0068) */
function formatRate(rate: number): string {
  return rate >= 1 ? rate.toFixed(2) : rate.toPrecision(2);
}

function SummaryResult({ data }: { data: BudgetSummary }) {
  const money = (n: number) => formatMoney(n, data.currency);
  const categories = CATEGORY_ORDER.filter((c) => (data.byCategory?.[c] ?? 0) > 0);

  if (data.total === 0) {
    return <p className="text-sm text-muted-foreground">No costs yet.</p>;
  }

  return (
    <div className="space-y-6">
      <p className="text-3xl font-semibold tabular-nums">{money(data.total)}</p>

      {categories.length > 0 && (
        <section className="space-y-2">
          <h3 className="text-sm font-medium">By category</h3>
          <dl className="grid gap-2 text-sm sm:grid-cols-3">
            {categories.map((c) => (
              <div key={c}>
                <dt className="text-muted-foreground">{CATEGORY_LABELS[c]}</dt>
                <dd className="tabular-nums">{money(data.byCategory[c])}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      {data.cityGroups?.length > 0 && (
        <section className="space-y-2">
          <h3 className="text-sm font-medium">By city</h3>
          <ul className="space-y-1 text-sm">
            {data.cityGroups.map((g) => (
              <li key={`${g.city}-${g.fromDay}`} className="flex justify-between gap-4">
                <span>
                  {g.city}{" "}
                  <span className="text-muted-foreground">
                    ({g.fromDay === g.toDay ? `day ${g.fromDay}` : `days ${g.fromDay}–${g.toDay}`})
                  </span>
                </span>
                <span className="tabular-nums">{money(g.subtotal)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {data.byDay?.length > 0 && (
        <details className="space-y-2">
          <summary className="cursor-pointer text-sm font-medium">By day</summary>
          <ul className="mt-2 space-y-1 text-sm">
            {data.byDay.map((d) => (
              <li key={d.dayId} className="flex justify-between gap-4">
                <span>
                  Day {d.dayNumber} · {d.city}{" "}
                  <span className="text-muted-foreground">{formatDate(d.date)}</span>
                </span>
                <span className="tabular-nums">{money(d.total)}</span>
              </li>
            ))}
            {data.unassignedTotal > 0 && (
              <li className="flex justify-between gap-4 text-muted-foreground">
                <span>Not on a day</span>
                <span className="tabular-nums">{money(data.unassignedTotal)}</span>
              </li>
            )}
          </ul>
        </details>
      )}

      {data.breakdown.length > 0 ? (
        <div className="space-y-1 text-sm">
          <p className="font-medium">Converted from other currencies</p>
          <ul className="space-y-1 text-muted-foreground">
            {data.breakdown.map((item) => (
              <li key={item.originalCurrency} className="tabular-nums">
                {formatMoney(item.originalTotal, item.originalCurrency)} → {money(item.convertedTotal)} (1{" "}
                {item.originalCurrency} = {formatRate(1 / item.exchangeRate)} {data.currency})
              </li>
            ))}
          </ul>
          {data.exchangeRateDate && (
            <p className="text-xs text-muted-foreground">
              Exchange rates of {formatDate(data.exchangeRateDate)}
              {data.exchangeRatesFromCache &&
                ". The rate service is unavailable, so the last saved rates were used"}
              .
            </p>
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
