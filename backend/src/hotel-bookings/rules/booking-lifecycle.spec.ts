import { BookingStatus } from '../../common/enums';
import { finishedStaysFilter, generateReference, groupFilter, startOfUtcDay } from './booking-lifecycle';

describe('booking lifecycle helpers', () => {
  const now = new Date('2026-12-10T15:30:00Z');

  it('startOfUtcDay drops the time part', () => {
    expect(startOfUtcDay(now).toISOString()).toBe('2026-12-10T00:00:00.000Z');
  });

  it('finishedStaysFilter only matches Confirmed stays that ended before today', () => {
    const f = finishedStaysFilter(now);
    expect(f.status).toBe(BookingStatus.CONFIRMED);
    expect(f.checkOut.$lt.toISOString()).toBe('2026-12-10T00:00:00.000Z');
  });

  it('upcoming = Confirmed or live hold', () => {
    const f = groupFilter('upcoming', now);
    expect(f.$or).toEqual([
      { status: BookingStatus.CONFIRMED },
      { status: BookingStatus.PENDING_PAYMENT, holdExpiresAt: { $gt: now } },
    ]);
  });

  it('past = Completed/Expired or a dead hold', () => {
    const f = groupFilter('past', now);
    expect(f.$or[0].status.$in).toEqual([BookingStatus.COMPLETED, BookingStatus.EXPIRED]);
    expect(f.$or[1]).toEqual({ status: BookingStatus.PENDING_PAYMENT, holdExpiresAt: { $lte: now } });
  });

  it('cancelled and no-group', () => {
    expect(groupFilter('cancelled', now)).toEqual({ status: BookingStatus.CANCELLED });
    expect(groupFilter(undefined, now)).toEqual({});
  });

  it('generateReference is HB- plus 10 hex chars and varies', () => {
    const a = generateReference();
    expect(a).toMatch(/^HB-[0-9A-F]{10}$/);
    expect(generateReference()).not.toBe(a);
  });
});
