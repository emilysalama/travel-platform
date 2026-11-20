import { calculateRefund, CancellationTier } from './refund-calculator';

describe('calculateRefund', () => {
  const tiers: CancellationTier[] = [
    { daysBefore: 14, refundPercentage: 100 },
    { daysBefore: 7, refundPercentage: 50 },
    { daysBefore: 2, refundPercentage: 25 },
  ];

  const baseNow = new Date('2026-12-01T12:00:00.000Z');
  const daysFromNow = (days: number) =>
    new Date(baseNow.getTime() + days * 24 * 60 * 60 * 1000);

  it('selects the highest tier not exceeding days remaining', () => {
    const res = calculateRefund({
      totalAmount: 500,
      eventDate: daysFromNow(10),
      tiers,
      cancellationDate: baseNow,
    });
    expect(res).toEqual({
      daysRemaining: 10,
      refundPercentage: 50,
      refundAmount: 250,
    });
  });

  it('matches an exact tier threshold inclusively', () => {
    const res = calculateRefund({
      totalAmount: 400,
      eventDate: daysFromNow(14),
      tiers,
      cancellationDate: baseNow,
    });
    expect(res.refundPercentage).toBe(100);
    expect(res.refundAmount).toBe(400);
  });

  it('returns 0% when days remaining is below all tier thresholds', () => {
    const res = calculateRefund({
      totalAmount: 400,
      eventDate: daysFromNow(1),
      tiers,
      cancellationDate: baseNow,
    });
    expect(res).toEqual({
      daysRemaining: 1,
      refundPercentage: 0,
      refundAmount: 0,
    });
  });

  it('returns 0% when event date has already passed', () => {
    const res = calculateRefund({
      totalAmount: 400,
      eventDate: daysFromNow(-1),
      tiers,
      cancellationDate: baseNow,
    });
    expect(res.refundPercentage).toBe(0);
    expect(res.refundAmount).toBe(0);
  });

  it('returns 100% for provider-initiated cancellations regardless of tiers', () => {
    const res = calculateRefund({
      totalAmount: 350.5,
      eventDate: daysFromNow(0),
      tiers,
      isProviderCancellation: true,
      cancellationDate: baseNow,
    });
    expect(res.refundPercentage).toBe(100);
    expect(res.refundAmount).toBe(350.5);
  });

  it('rounds refund amounts cleanly to 2 decimal places', () => {
    const res = calculateRefund({
      totalAmount: 99.99,
      eventDate: daysFromNow(3),
      tiers: [{ daysBefore: 2, refundPercentage: 33 }],
      cancellationDate: baseNow,
    });
    expect(res.refundAmount).toBe(33);
  });
});
