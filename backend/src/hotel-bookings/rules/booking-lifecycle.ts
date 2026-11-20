import { randomBytes } from 'crypto';
import { BookingStatus } from '../../common/enums';
import type { BookingGroup } from '../dto/list-hotel-bookings-query.dto';

/** 00:00 UTC of the day containing `d` (stays are stored as UTC-midnight dates). */
export function startOfUtcDay(d: Date): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

/**
 * HTL-23 / GEN-11: a Confirmed reservation is Completed once its check-out
 * date has passed. This is the filter for reservations that should flip now.
 */
export function finishedStaysFilter(now: Date): Record<string, any> {
  return { status: BookingStatus.CONFIRMED, checkOut: { $lt: startOfUtcDay(now) } };
}

/**
 * HTL-20: Upcoming = Confirmed or a live Pending Payment hold,
 * Past = Completed or Expired (including holds that ran out),
 * Cancelled = Cancelled. No group = everything.
 */
export function groupFilter(group: BookingGroup | undefined, now: Date): Record<string, any> {
  const liveHold = { status: BookingStatus.PENDING_PAYMENT, holdExpiresAt: { $gt: now } };
  const deadHold = { status: BookingStatus.PENDING_PAYMENT, holdExpiresAt: { $lte: now } };
  switch (group) {
    case 'upcoming':
      return { $or: [{ status: BookingStatus.CONFIRMED }, liveHold] };
    case 'past':
      return { $or: [{ status: { $in: [BookingStatus.COMPLETED, BookingStatus.EXPIRED] } }, deadHold] };
    case 'cancelled':
      return { status: BookingStatus.CANCELLED };
    default:
      return {};
  }
}

/** HTL-17: human-readable unique reference, e.g. HB-3F9A1C07D2 */
export function generateReference(): string {
  return `HB-${randomBytes(5).toString('hex').toUpperCase()}`;
}
