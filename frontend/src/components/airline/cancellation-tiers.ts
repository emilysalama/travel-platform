// FLT-09: plain-language description of refund tiers. No hooks, so server pages can use it too.
import type { CancellationTier } from "./flight-types";

export function describeTiers(tiers: CancellationTier[]): string[] {
  const valid = tiers
    .filter((t) => Number.isInteger(t.daysBeforeDeparture) && Number.isFinite(t.refundPercentage))
    .sort((a, b) => b.daysBeforeDeparture - a.daysBeforeDeparture);
  if (valid.length === 0) return ["No tiers: cancelling never gives a refund."];
  const lines = valid.map((t, i) => {
    const upper = i === 0 ? null : valid[i - 1].daysBeforeDeparture;
    const range = upper === null ? `${t.daysBeforeDeparture} or more days` : `${t.daysBeforeDeparture}–${upper - 1} days`;
    return `${range} before departure: ${t.refundPercentage}% refund`;
  });
  const lowest = valid[valid.length - 1].daysBeforeDeparture;
  if (lowest > 0) lines.push(`Less than ${lowest} ${lowest === 1 ? "day" : "days"} before departure: no refund`);
  return lines;
}
