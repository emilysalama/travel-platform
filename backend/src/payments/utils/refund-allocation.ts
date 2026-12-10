export interface RefundablePayment {
  id: string;
  amount: number;
}

export interface RefundPart {
  paymentId: string;
  amount: number;
}

export const roundMoney = (value: number) => Math.round(value * 100) / 100;

/**
 * FLT-27: a changed flight booking can have more than one succeeded payment
 * (the original payment plus fare-difference payments). Splits a refund over
 * those payments in order, never taking more from a payment than is still
 * refundable on it. `unallocated` > 0 means the payments cannot cover it.
 */
export function allocateRefund(
  payments: RefundablePayment[],
  alreadyRefunded: Map<string, number>,
  amount: number,
): { parts: RefundPart[]; unallocated: number } {
  const parts: RefundPart[] = [];
  let remaining = roundMoney(amount);

  for (const payment of payments) {
    if (remaining <= 0) break;
    const refundable = roundMoney(
      payment.amount - (alreadyRefunded.get(payment.id) ?? 0),
    );
    if (refundable <= 0) continue;
    const part = roundMoney(Math.min(refundable, remaining));
    parts.push({ paymentId: payment.id, amount: part });
    remaining = roundMoney(remaining - part);
  }

  return { parts, unallocated: Math.max(0, remaining) };
}
