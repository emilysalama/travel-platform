export const PLATFORM_CURRENCY = "USD";

export function formatMoney(amount: number, currency = PLATFORM_CURRENCY): string {
  const safeCurrency = (currency || PLATFORM_CURRENCY).toUpperCase();
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: safeCurrency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${safeCurrency} ${amount.toFixed(2)}`;
  }
}
