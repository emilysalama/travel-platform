import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateHotelBookingDto } from '../dto/create-hotel-booking.dto';
import { ListHotelBookingsQueryDto } from '../dto/list-hotel-bookings-query.dto';
import { CreateReviewDto } from '../../reviews/dto/review.dto';
import {
  assertNoConflicts,
  assertNoDuplicateRooms,
  assertRoomsBookable,
  computeTotal,
  findConflictingRoomIds,
  holdExpiry,
  isBlocking,
  rangesOverlap,
  validateGuests,
  validateStay,
} from './booking-rules';
import { BookableRoom } from './room-inventory.port';

const d = (s: string) => new Date(`${s}T00:00:00Z`);
const NOW = new Date('2026-11-12T12:00:00Z');
const room = (
  id: string,
  maxOccupancy = 2,
  pricePerNight = 100,
  isActive = true,
): BookableRoom => ({
  id,
  hotelId: 'h',
  name: `R-${id}`,
  type: 'Double',
  maxOccupancy,
  pricePerNight,
  isActive,
});

describe('validateStay', () => {
  it('counts nights', () =>
    expect(validateStay('2026-12-20', '2026-12-23', NOW).nights).toBe(3));
  it('allows check-in today', () =>
    expect(validateStay('2026-11-12', '2026-11-13', NOW).nights).toBe(1));
  it('rejects past check-in', () =>
    expect(() => validateStay('2026-11-11', '2026-11-13', NOW)).toThrow(
      'past',
    ));
  it('rejects checkout == checkin', () =>
    expect(() => validateStay('2026-12-20', '2026-12-20', NOW)).toThrow(
      'after',
    ));
  it('rejects checkout before checkin', () =>
    expect(() => validateStay('2026-12-20', '2026-12-19', NOW)).toThrow(
      'after',
    ));
  it('rejects impossible dates', () =>
    expect(() => validateStay('2026-02-30', '2026-03-02', NOW)).toThrow(
      'Invalid',
    ));
});

describe('guests', () => {
  const rooms = [room('a', 2), room('b', 3)];
  it('accepts valid assignment', () =>
    expect(() =>
      validateGuests(
        [
          { roomId: 'a', adults: 2, children: [] },
          { roomId: 'b', adults: 1, children: [5, 7] },
        ],
        rooms,
      ),
    ).not.toThrow());
  it('needs an adult overall', () =>
    expect(() =>
      validateGuests([{ roomId: 'a', adults: 0, children: [5] }], rooms),
    ).toThrow('adult'));
  it('adult only needed once across rooms', () =>
    expect(() =>
      validateGuests(
        [
          { roomId: 'a', adults: 1, children: [] },
          { roomId: 'b', adults: 0, children: [3] },
        ],
        rooms,
      ),
    ).not.toThrow());
  it('rejects over occupancy (children count)', () =>
    expect(() =>
      validateGuests([{ roomId: 'a', adults: 2, children: [1] }], rooms),
    ).toThrow('fits 2'));
  it('rejects empty room', () =>
    expect(() =>
      validateGuests(
        [
          { roomId: 'a', adults: 1, children: [] },
          { roomId: 'b', adults: 0, children: [] },
        ],
        rooms,
      ),
    ).toThrow('at least one guest'));
  it('rejects duplicate rooms', () =>
    expect(() =>
      assertNoDuplicateRooms([
        { roomId: 'a', adults: 1, children: [] },
        { roomId: 'a', adults: 1, children: [] },
      ]),
    ).toThrow('more than once'));
  it('rejects unknown / inactive rooms', () => {
    expect(() =>
      assertRoomsBookable([{ roomId: 'x', adults: 1, children: [] }], rooms),
    ).toThrow('not found');
    expect(() =>
      assertRoomsBookable(
        [{ roomId: 'z', adults: 1, children: [] }],
        [room('z', 2, 10, false)],
      ),
    ).toThrow('not available');
  });
});

describe('price and hold', () => {
  it('sums nights x each room price', () =>
    expect(computeTotal(3, [room('a', 2, 100), room('b', 2, 150.5)])).toBe(
      751.5,
    ));
  it('avoids float drift', () =>
    expect(computeTotal(3, [room('a', 2, 0.1)])).toBe(0.3));
  it('hold lasts 10 minutes', () =>
    expect(holdExpiry(NOW).getTime() - NOW.getTime()).toBe(600_000));
});

describe('overlap', () => {
  it('back-to-back stays do not overlap', () =>
    expect(
      rangesOverlap(
        d('2026-12-01'),
        d('2026-12-05'),
        d('2026-12-05'),
        d('2026-12-08'),
      ),
    ).toBe(false));
  it('partial overlap', () =>
    expect(
      rangesOverlap(
        d('2026-12-01'),
        d('2026-12-05'),
        d('2026-12-04'),
        d('2026-12-08'),
      ),
    ).toBe(true));
  it('contained', () =>
    expect(
      rangesOverlap(
        d('2026-12-01'),
        d('2026-12-10'),
        d('2026-12-03'),
        d('2026-12-04'),
      ),
    ).toBe(true));

  const base = {
    checkIn: d('2026-12-01'),
    checkOut: d('2026-12-05'),
    roomIds: ['a'],
  };
  const future = new Date(NOW.getTime() + 60_000);
  const past = new Date(NOW.getTime() - 60_000);
  it('confirmed blocks', () =>
    expect(isBlocking({ status: 'Confirmed' }, NOW)).toBe(true));
  it('live hold blocks, expired hold does not', () => {
    expect(
      isBlocking({ status: 'Pending Payment', holdExpiresAt: future }, NOW),
    ).toBe(true);
    expect(
      isBlocking({ status: 'Pending Payment', holdExpiresAt: past }, NOW),
    ).toBe(false);
  });
  it('cancelled/expired/completed do not block', () => {
    for (const s of ['Cancelled', 'Expired', 'Completed'])
      expect(isBlocking({ status: s }, NOW)).toBe(false);
  });
  it('finds conflicting rooms only for blocking overlaps', () => {
    const existing = [
      { ...base, status: 'Confirmed', roomIds: ['a', 'x'] },
      {
        ...base,
        status: 'Pending Payment',
        holdExpiresAt: past,
        roomIds: ['b'],
      },
      { ...base, status: 'Cancelled', roomIds: ['c'] },
    ];
    const stay = { checkIn: d('2026-12-03'), checkOut: d('2026-12-06') };
    expect(
      findConflictingRoomIds(['a', 'b', 'c', 'd'], stay, existing, NOW),
    ).toEqual(['a']);
  });
  it('any conflict rejects the whole request', () => {
    expect(() => assertNoConflicts(['a'])).toThrow('not available');
    expect(() => assertNoConflicts([])).not.toThrow();
  });
});

describe('DTO validation', () => {
  const ok = {
    hotelId: '507f1f77bcf86cd799439011',
    checkIn: '2026-12-20',
    checkOut: '2026-12-23',
    rooms: [
      { roomId: '507f1f77bcf86cd799439012', adults: 2, children: [4, 17] },
    ],
  };
  const errs = async (cls: new () => object, v: object) =>
    (await validate(plainToInstance(cls, v))).length;
  it('valid booking', async () =>
    expect(await errs(CreateHotelBookingDto, ok)).toBe(0));
  it('no rooms', async () =>
    expect(
      await errs(CreateHotelBookingDto, { ...ok, rooms: [] }),
    ).toBeGreaterThan(0));
  it('child age 18', async () =>
    expect(
      await errs(CreateHotelBookingDto, {
        ...ok,
        rooms: [{ ...ok.rooms[0], children: [18] }],
      }),
    ).toBeGreaterThan(0));
  it('negative child age', async () =>
    expect(
      await errs(CreateHotelBookingDto, {
        ...ok,
        rooms: [{ ...ok.rooms[0], children: [-1] }],
      }),
    ).toBeGreaterThan(0));
  it('bad roomId', async () =>
    expect(
      await errs(CreateHotelBookingDto, {
        ...ok,
        rooms: [{ ...ok.rooms[0], roomId: 'nope' }],
      }),
    ).toBeGreaterThan(0));
  it('bad date format', async () =>
    expect(
      await errs(CreateHotelBookingDto, { ...ok, checkIn: '20/12/2026' }),
    ).toBeGreaterThan(0));
  it('review rating 0 / 6 / 1001 chars', async () => {
    expect(await errs(CreateReviewDto, { rating: 5, comment: 'good' })).toBe(0);
    expect(await errs(CreateReviewDto, { rating: 5 })).toBe(0);
    expect(await errs(CreateReviewDto, { rating: 0 })).toBeGreaterThan(0);
    expect(await errs(CreateReviewDto, { rating: 6 })).toBeGreaterThan(0);
    expect(
      await errs(CreateReviewDto, { rating: 3, comment: 'x'.repeat(1001) }),
    ).toBeGreaterThan(0);
  });
  it('list query defaults and string coercion', async () => {
    const q = plainToInstance(ListHotelBookingsQueryDto, {
      page: '2',
      group: 'past',
    });
    expect(await validate(q)).toHaveLength(0);
    expect(q.page).toBe(2);
    expect(
      await errs(ListHotelBookingsQueryDto, { group: 'weird' }),
    ).toBeGreaterThan(0);
  });
});
