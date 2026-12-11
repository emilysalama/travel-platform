import { BookingStatus } from '../common/enums';

/**
 * GEN-11: a Confirmed flight booking becomes Completed once every segment has
 * arrived (Pending Payment -> Confirmed -> Completed).
 */
export function finishedFlightBookingsFilter(now: Date): Record<string, unknown> {
  return {
    status: BookingStatus.CONFIRMED,
    'segments.0': { $exists: true },
    segments: { $not: { $elemMatch: { arrivalTime: { $gt: now } } } },
  };
}
