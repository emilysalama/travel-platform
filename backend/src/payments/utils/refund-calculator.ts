export interface CancellationTier {
  daysBefore: number;
  refundPercentage: number;
}

export interface RefundCalculationResult {
  daysRemaining: number;
  refundPercentage: number;
  refundAmount: number;
}

const MS_PER_DAY = 1000 * 60 * 60 * 24;

export function calculateRefund(params: {
  totalAmount: number;
  eventDate: Date;
  tiers: CancellationTier[];
  isProviderCancellation?: boolean;
  cancellationDate?: Date;
}): RefundCalculationResult {
  const {
    totalAmount,
    eventDate,
    tiers,
    isProviderCancellation = false,
    cancellationDate = new Date(),
  } = params;

  const daysRemaining = Math.floor(
    (eventDate.getTime() - cancellationDate.getTime()) / MS_PER_DAY,
  );

  if (isProviderCancellation) {
    return {
      daysRemaining: Math.max(0, daysRemaining),
      refundPercentage: 100,
      refundAmount: roundCurrency(totalAmount),
    };
  }

  if (daysRemaining < 0 || !tiers || tiers.length === 0) {
    return {
      daysRemaining,
      refundPercentage: 0,
      refundAmount: 0,
    };
  }

  const applicable = tiers
    .filter((t) => t.daysBefore <= daysRemaining)
    .sort((a, b) => b.daysBefore - a.daysBefore);

  if (applicable.length === 0) {
    return {
      daysRemaining,
      refundPercentage: 0,
      refundAmount: 0,
    };
  }

  const refundPercentage = Math.min(
    100,
    Math.max(0, applicable[0].refundPercentage),
  );
  const refundAmount = roundCurrency((totalAmount * refundPercentage) / 100);

  return {
    daysRemaining,
    refundPercentage,
    refundAmount,
  };
}

function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}
