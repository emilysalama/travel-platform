// Shared helpers for the itinerary budget (ITN-14, 16, 18).

export const BUDGET_CATEGORIES = [
  { value: "food", label: "Food" },
  { value: "accommodation", label: "Accommodation" },
  { value: "local_transport", label: "Local transport" },
  { value: "activities", label: "Activities" },
] as const;

export function categoryLabel(value: string): string {
  return BUDGET_CATEGORIES.find((c) => c.value === value)?.label ?? value;
}

/** "EUR 25.50" style amount (always the code, so EGP and USD look alike); plain text for an unknown code. */
export function formatMoney(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat("en-GB", { style: "currency", currency, currencyDisplay: "code" }).format(amount);
  } catch {
    return `${amount.toFixed(2)} ${currency}`;
  }
}

/** Same rules as the backend: 0 or more, at most 2 decimals; 3-letter currency code. */
export const AMOUNT_PATTERN = /^\d+(\.\d{1,2})?$/;
export const CURRENCY_PATTERN = /^[A-Za-z]{3}$/;
export const AMOUNT_MESSAGE = "Enter an amount of 0 or more, with at most 2 decimals.";
export const CURRENCY_MESSAGE = "Choose a currency.";

/** The currency used most often in the itinerary, as a sensible default. */
export function mostUsedCurrency(items: { currency: string }[], fallback = "EGP"): string {
  const counts = new Map<string, number>();
  for (const { currency } of items) counts.set(currency, (counts.get(currency) ?? 0) + 1);
  let best = fallback;
  let bestCount = 0;
  for (const [currency, count] of counts) {
    if (count > bestCount) {
      best = currency;
      bestCount = count;
    }
  }
  return best;
}