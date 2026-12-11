/** Formats an amount as money, e.g. 350 EGP -> "EGP 350.00". */
export function formatMoneyLabel(amount: number, currency = 'EGP'): string {
  const code = (currency || 'EGP').toUpperCase();
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: code,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${code} ${amount.toFixed(2)}`;
  }
}
