import { BadRequestException, ConflictException } from '@nestjs/common';
import { HOLD_MINUTES } from '../../common/constants';
import { BookingStatus } from '../../common/enums';
import { BookableRoom } from './room-inventory.port';

/**
 * Pure booking rules for HTL-16 / HTL-18. No database access, so they are easy
 * to unit test. Dates are date-only and handled in UTC; a stay is the
 * half-open range [checkIn, checkOut), so a stay may start on the day another
 * ends.
 */

const MS_PER_DAY = 86_400_000;

export interface GuestSelection {
  roomId: string;
  adults: number;
  children: number[];
}

export interface Stay {
  checkIn: Date;
  checkOut: Date;
  nights: number;
}

export function parseDateOnly(value: string): Date {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m)
    throw new BadRequestException(
      `Invalid date "${value}", expected YYYY-MM-DD`,
    );
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  if (
    date.getUTCFullYear() !== y ||
    date.getUTCMonth() !== mo - 1 ||
    date.getUTCDate() !== d
  ) {
    throw new BadRequestException(`Invalid date "${value}"`);
  }
  return date;
}

/** Check-out after check-in, check-in not in the past (HTL-11, HTL-18). */
export function validateStay(
  checkIn: string,
  checkOut: string,
  now: Date = new Date(),
): Stay {
  const start = parseDateOnly(checkIn);
  const end = parseDateOnly(checkOut);
  const today = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );
  if (start < today)
    throw new BadRequestException('Check-in cannot be in the past');
  if (end <= start)
    throw new BadRequestException('Check-out must be after check-in');
  return {
    checkIn: start,
    checkOut: end,
    nights: Math.round((end.getTime() - start.getTime()) / MS_PER_DAY),
  };
}

/** Same room twice in one request is a client error. */
export function assertNoDuplicateRooms(selections: GuestSelection[]): void {
  const ids = selections.map((s) => s.roomId);
  if (new Set(ids).size !== ids.length) {
    throw new BadRequestException(
      'The same room cannot be selected more than once',
    );
  }
}

/** Every requested room must exist in this hotel and be active. */
export function assertRoomsBookable(
  selections: GuestSelection[],
  rooms: BookableRoom[],
): void {
  const byId = new Map(rooms.map((r) => [r.id, r]));
  for (const s of selections) {
    const room = byId.get(s.roomId);
    if (!room)
      throw new BadRequestException(
        `Room ${s.roomId} was not found in this hotel`,
      );
    if (!room.isActive)
      throw new BadRequestException(
        `Room ${s.roomId} is not available for booking`,
      );
  }
}

/**
 * At least one adult in the whole reservation, and no room over its maximum
 * occupancy (adults + children) (HTL-16).
 */
export function validateGuests(
  selections: GuestSelection[],
  rooms: BookableRoom[],
): void {
  const byId = new Map(rooms.map((r) => [r.id, r]));
  const totalAdults = selections.reduce((sum, s) => sum + s.adults, 0);
  if (totalAdults < 1)
    throw new BadRequestException('At least one adult is required');
  for (const s of selections) {
    const room = byId.get(s.roomId);
    if (!room) continue; // assertRoomsBookable reports this
    const guests = s.adults + s.children.length;
    if (guests < 1)
      throw new BadRequestException(
        `Room ${room.type} must have at least one guest`,
      );
    if (guests > room.maxOccupancy) {
      throw new BadRequestException(
        `Room ${room.type} fits ${room.maxOccupancy} guests but ${guests} were assigned`,
      );
    }
  }
}

/** Sum over rooms of nights x that room's price now, rounded to cents. */
export function computeTotal(
  nights: number,
  rooms: Pick<BookableRoom, 'pricePerNight'>[],
): number {
  const cents = rooms.reduce(
    (sum, r) => sum + Math.round(r.pricePerNight * 100) * nights,
    0,
  );
  return cents / 100;
}

export function holdExpiry(now: Date = new Date()): Date {
  return new Date(now.getTime() + HOLD_MINUTES * 60_000);
}

/** Half-open ranges: back-to-back stays do not overlap. */
export function rangesOverlap(
  aIn: Date,
  aOut: Date,
  bIn: Date,
  bOut: Date,
): boolean {
  return aIn < bOut && bIn < aOut;
}

export interface ExistingReservation {
  status: BookingStatus | string;
  holdExpiresAt?: Date | null;
  checkIn: Date;
  checkOut: Date;
  roomIds: string[];
}

/** Confirmed, or Pending Payment with an unexpired hold (HTL-18). */
export function isBlocking(
  r: Pick<ExistingReservation, 'status' | 'holdExpiresAt'>,
  now: Date = new Date(),
): boolean {
  if (r.status === BookingStatus.CONFIRMED) return true;
  return (
    r.status === BookingStatus.PENDING_PAYMENT &&
    !!r.holdExpiresAt &&
    r.holdExpiresAt > now
  );
}

/** Requested rooms already taken for the stay by a blocking reservation. */
export function findConflictingRoomIds(
  roomIds: string[],
  stay: Pick<Stay, 'checkIn' | 'checkOut'>,
  existing: ExistingReservation[],
  now: Date = new Date(),
): string[] {
  const wanted = new Set(roomIds);
  const conflicts = new Set<string>();
  for (const r of existing) {
    if (
      !isBlocking(r, now) ||
      !rangesOverlap(stay.checkIn, stay.checkOut, r.checkIn, r.checkOut)
    )
      continue;
    for (const id of r.roomIds) if (wanted.has(id)) conflicts.add(id);
  }
  return [...conflicts];
}

/** All-or-nothing: if any room conflicts, reject the whole request (HTL-18). */
export function assertNoConflicts(conflicts: string[]): void {
  if (conflicts.length > 0) {
    throw new ConflictException(
      `Room(s) not available for the selected dates: ${conflicts.join(', ')}`,
    );
  }
}
