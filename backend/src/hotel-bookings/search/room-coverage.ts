/** Pure helpers for hotel search (HTL-11, HTL-12, HTL-15). No database here. */

export interface AvailabilityRange {
  startDate: Date;
  endDate: Date;
  status: 'Available' | 'Blocked';
}

export interface FreeRoom {
  id: string;
  name: string;
  type: string;
  numberOfBeds: number;
  maxOccupancy: number;
  pricePerNight: number;
}

/**
 * HTL-04 / HTL-06: the whole stay [checkIn, checkOut) must be covered by
 * Available ranges (adjacent ranges count together) and must not touch a
 * Blocked range. Same rule M4 uses when a single room is booked.
 */
export function isStayCovered(
  ranges: AvailabilityRange[],
  checkIn: Date,
  checkOut: Date,
): boolean {
  const overlapping = ranges.filter(
    (r) => r.startDate < checkOut && r.endDate > checkIn,
  );
  if (overlapping.some((r) => r.status === 'Blocked')) return false;

  const available = overlapping
    .filter((r) => r.status === 'Available')
    .sort((a, b) => a.startDate.getTime() - b.startDate.getTime());

  let coveredUntil = checkIn.getTime();
  for (const r of available) {
    if (r.startDate.getTime() > coveredUntil) return false; // gap
    coveredUntil = Math.max(coveredUntil, r.endDate.getTime());
    if (coveredUntil >= checkOut.getTime()) return true;
  }
  return false;
}

/**
 * HTL-11: a hotel qualifies if it has at least `rooms` free rooms and the
 * `rooms` largest of them can together hold `guests`.
 */
export function canHostGuests(
  freeRooms: Pick<FreeRoom, 'maxOccupancy'>[],
  guests: number,
  rooms: number,
): boolean {
  if (freeRooms.length < rooms) return false;
  const capacity = [...freeRooms]
    .sort((a, b) => b.maxOccupancy - a.maxOccupancy)
    .slice(0, rooms)
    .reduce((sum, r) => sum + r.maxOccupancy, 0);
  return capacity >= guests;
}

/** HTL-12: the hotel's price is its cheapest free room. */
export function cheapestPrice(freeRooms: Pick<FreeRoom, 'pricePerNight'>[]): number {
  return Math.min(...freeRooms.map((r) => r.pricePerNight));
}

export function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
