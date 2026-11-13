import { ConflictException, NotFoundException } from '@nestjs/common';
import { Types } from 'mongoose';
import { BookingStatus } from '../common/enums';
import { HotelBookingsService } from './hotel-bookings.service';
import { BookableRoom, RoomInventoryPort } from './rules/room-inventory.port';

const HOTEL = new Types.ObjectId().toHexString();
const USER = new Types.ObjectId().toHexString();
const ROOM_A = new Types.ObjectId().toHexString();
const ROOM_B = new Types.ObjectId().toHexString();
const day = (n: number) => {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() + n);
  return d;
};
const iso = (n: number) => day(n).toISOString().slice(0, 10);

const rooms: BookableRoom[] = [
  {
    id: ROOM_A,
    hotelId: HOTEL,
    name: '101',
    type: 'Double',
    maxOccupancy: 2,
    pricePerNight: 100,
    isActive: true,
  },
  {
    id: ROOM_B,
    hotelId: HOTEL,
    name: '102',
    type: 'Suite',
    maxOccupancy: 4,
    pricePerNight: 250.5,
    isActive: true,
  },
];

// ---- tiny in-memory stand-in for the Mongoose model (only what the service uses)
const val = (v: any) =>
  v instanceof Date
    ? v.getTime()
    : v instanceof Types.ObjectId
      ? v.toHexString()
      : v;
function matches(doc: any, f: any): boolean {
  if (f.hotelId && String(doc.hotelId) !== String(f.hotelId)) return false;
  if (f['rooms.roomId']) {
    const wanted = (f['rooms.roomId'].$in ?? [f['rooms.roomId']]).map(String);
    if (!doc.rooms.some((r: any) => wanted.includes(String(r.roomId))))
      return false;
  }
  if (f.status && !(f.status.$in ?? [f.status]).includes(doc.status))
    return false;
  if (
    f.holdExpiresAt &&
    !(doc.holdExpiresAt && val(doc.holdExpiresAt) > val(f.holdExpiresAt.$gt))
  )
    return false;
  if (f.checkIn && !(val(doc.checkIn) < val(f.checkIn.$lt))) return false;
  if (f.checkOut && !(val(doc.checkOut) > val(f.checkOut.$gt))) return false;
  if (f._id && !(val(doc._id) < val(f._id.$lt))) return false;
  return true;
}
function setup(
  opts: { raceOf?: number; open?: boolean; bookable?: boolean } = {},
) {
  const store: any[] = [];
  let arrived = 0;
  let release!: () => void;
  const gate = new Promise<void>((r) => (release = r));
  const model: any = {
    find: (f: any) => {
      let skip = 0;
      let limit = Infinity;
      const q: any = {
        select: () => q,
        sort: () => q,
        populate: () => q,
        lean: () => q,
        skip: (n: number) => ((skip = n), q),
        limit: (n: number) => ((limit = n), q),
        exec: async () => {
          const res = store.filter((d) => matches(d, f));
          if (opts.raceOf && !f._id) {
            // hold every first-pass check until all racing requests have looked
            if (++arrived >= opts.raceOf) release();
            await gate;
          }
          return res.slice(skip, skip + limit);
        },
      };
      return q;
    },
    countDocuments: (f: any) => ({
      exec: async () => store.filter((d) => matches(d, f)).length,
    }),
    exists: (f: any) => ({
      exec: async () => (store.some((d) => matches(d, f)) ? { _id: 1 } : null),
    }),
    create: async (d: any) => {
      const doc = { _id: new Types.ObjectId(), ...d };
      store.push(doc);
      await new Promise((r) => setImmediate(r));
      return doc;
    },
    deleteOne: async ({ _id }: any) => {
      const i = store.findIndex((d) => d._id.equals(_id));
      if (i >= 0) store.splice(i, 1);
    },
  };
  const inventory: RoomInventoryPort = {
    isHotelBookable: async () => opts.bookable ?? true,
    findRooms: async (_h, ids) => rooms.filter((r) => ids.includes(r.id)),
    isRoomOpenForRange: async () => opts.open ?? true,
  };
  return { store, service: new HotelBookingsService(model, inventory) };
}
const dto = (over: any = {}) => ({
  hotelId: HOTEL,
  checkIn: iso(10),
  checkOut: iso(13),
  rooms: [{ roomId: ROOM_A, adults: 2, children: [] as number[] }],
  ...over,
});
const seed = (store: any[], o: any) =>
  store.push({
    _id: new Types.ObjectId(),
    rooms: [{ roomId: new Types.ObjectId(ROOM_A) }],
    checkIn: day(10),
    checkOut: day(13),
    ...o,
  });

describe('createReservation', () => {
  it('saves a Pending Payment reservation with snapshot, total and 10 min hold', async () => {
    const { service, store } = setup();
    const before = Date.now();
    const doc: any = await service.createReservation(
      dto({
        rooms: [
          { roomId: ROOM_A, adults: 2, children: [] },
          { roomId: ROOM_B, adults: 1, children: [5, 9] },
        ],
      }) as any,
      USER,
    );
    expect(store).toHaveLength(1);
    expect(doc.status).toBe(BookingStatus.PENDING_PAYMENT);
    expect(doc.nights).toBe(3);
    expect(doc.totalPrice).toBe(3 * 100 + 3 * 250.5);
    expect(doc.rooms[1]).toMatchObject({
      name: '102',
      type: 'Suite',
      pricePerNight: 250.5,
      adults: 1,
      children: [5, 9],
    });
    expect(doc.holdExpiresAt.getTime() - before).toBeGreaterThanOrEqual(
      600_000 - 50,
    );
    expect(doc.holdExpiresAt.getTime() - before).toBeLessThan(600_000 + 5_000);
  });

  it('rejects a hotel that is not bookable', async () => {
    const { service, store } = setup({ bookable: false });
    await expect(
      service.createReservation(dto() as any, USER),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(store).toHaveLength(0);
  });

  it('rejects a room that is not open for the dates', async () => {
    const { service, store } = setup({ open: false });
    await expect(
      service.createReservation(dto() as any, USER),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(store).toHaveLength(0);
  });

  it('rejects bad input before touching the database', async () => {
    const { service } = setup();
    await expect(
      service.createReservation(dto({ checkOut: iso(10) }) as any, USER),
    ).rejects.toThrow('after');
    await expect(
      service.createReservation(dto({ checkIn: iso(-1) }) as any, USER),
    ).rejects.toThrow('past');
    await expect(
      service.createReservation(
        dto({ rooms: [{ roomId: ROOM_A, adults: 3, children: [] }] }) as any,
        USER,
      ),
    ).rejects.toThrow('fits 2');
    await expect(
      service.createReservation(
        dto({ rooms: [{ roomId: ROOM_A, adults: 0, children: [4] }] }) as any,
        USER,
      ),
    ).rejects.toThrow('adult');
  });

  it('a Confirmed overlapping reservation blocks it', async () => {
    const { service, store } = setup();
    seed(store, {
      status: BookingStatus.CONFIRMED,
      checkIn: day(11),
      checkOut: day(12),
    });
    await expect(
      service.createReservation(dto() as any, USER),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(store).toHaveLength(1);
  });

  it('a live hold blocks, an expired hold does not', async () => {
    const live = setup();
    seed(live.store, {
      status: BookingStatus.PENDING_PAYMENT,
      holdExpiresAt: new Date(Date.now() + 60_000),
    });
    await expect(
      live.service.createReservation(dto() as any, USER),
    ).rejects.toBeInstanceOf(ConflictException);

    const stale = setup();
    seed(stale.store, {
      status: BookingStatus.PENDING_PAYMENT,
      holdExpiresAt: new Date(Date.now() - 60_000),
    });
    await expect(
      stale.service.createReservation(dto() as any, USER),
    ).resolves.toBeDefined();
  });

  it('cancelled reservations and back-to-back stays do not block', async () => {
    const { service, store } = setup();
    seed(store, { status: BookingStatus.CANCELLED });
    seed(store, {
      status: BookingStatus.CONFIRMED,
      checkIn: day(7),
      checkOut: day(10),
    });
    seed(store, {
      status: BookingStatus.CONFIRMED,
      checkIn: day(13),
      checkOut: day(15),
    });
    await expect(
      service.createReservation(dto() as any, USER),
    ).resolves.toBeDefined();
  });

  it('all or nothing: one taken room rejects the whole multi-room request', async () => {
    const { service, store } = setup();
    seed(store, {
      status: BookingStatus.CONFIRMED,
      rooms: [{ roomId: new Types.ObjectId(ROOM_B) }],
    });
    const req = dto({
      rooms: [
        { roomId: ROOM_A, adults: 2, children: [] },
        { roomId: ROOM_B, adults: 1, children: [] },
      ],
    });
    await expect(service.createReservation(req as any, USER)).rejects.toThrow(
      ROOM_B,
    );
    expect(store).toHaveLength(1); // only the seeded one, nothing held
  });

  it('RACE: 2 users book the same room at the same moment, exactly one wins', async () => {
    const { service, store } = setup({ raceOf: 2 });
    const results = await Promise.allSettled([
      service.createReservation(dto() as any, USER),
      service.createReservation(dto() as any, USER),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const rejected = results.filter(
      (r) => r.status === 'rejected',
    ) as PromiseRejectedResult[];
    expect(rejected).toHaveLength(1);
    expect(rejected[0].reason).toBeInstanceOf(ConflictException);
    expect(store).toHaveLength(1);
  });

  it('RACE: 5 users at once, exactly one wins', async () => {
    const { service, store } = setup({ raceOf: 5 });
    const results = await Promise.allSettled(
      Array.from({ length: 5 }, () =>
        service.createReservation(dto() as any, USER),
      ),
    );
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(store).toHaveLength(1);
  });

  it('RACE: different rooms at the same moment both succeed', async () => {
    const { service, store } = setup({ raceOf: 2 });
    const results = await Promise.allSettled([
      service.createReservation(
        dto({ rooms: [{ roomId: ROOM_A, adults: 1, children: [] }] }) as any,
        USER,
      ),
      service.createReservation(
        dto({ rooms: [{ roomId: ROOM_B, adults: 1, children: [] }] }) as any,
        USER,
      ),
    ]);
    expect(results.every((r) => r.status === 'fulfilled')).toBe(true);
    expect(store).toHaveLength(2);
  });
});

describe('reservation reader (for M4)', () => {
  const roomA = new Types.ObjectId(ROOM_A);
  const live = new Date(Date.now() + 60_000);
  const stale = new Date(Date.now() - 60_000);

  it('hasBlockingReservation: overlap yes, back-to-back no, expired hold no', async () => {
    const { service, store } = setup();
    seed(store, {
      status: BookingStatus.CONFIRMED,
      checkIn: day(10),
      checkOut: day(13),
    });
    expect(await service.hasBlockingReservation(ROOM_A, day(12), day(14))).toBe(
      true,
    );
    expect(await service.hasBlockingReservation(ROOM_A, day(13), day(15))).toBe(
      false,
    );
    expect(await service.hasBlockingReservation(ROOM_B, day(10), day(13))).toBe(
      false,
    );

    const t = setup();
    seed(t.store, {
      status: BookingStatus.PENDING_PAYMENT,
      holdExpiresAt: stale,
    });
    expect(
      await t.service.hasBlockingReservation(ROOM_A, day(10), day(13)),
    ).toBe(false);
    seed(t.store, {
      status: BookingStatus.PENDING_PAYMENT,
      holdExpiresAt: live,
    });
    expect(
      await t.service.hasBlockingReservation(ROOM_A, day(10), day(13)),
    ).toBe(true);
  });

  it('hasEverBeenReserved: confirmed history counts, expired holds do not', async () => {
    for (const status of [
      BookingStatus.CONFIRMED,
      BookingStatus.COMPLETED,
      BookingStatus.CANCELLED,
    ]) {
      const { service, store } = setup();
      seed(store, { status });
      expect(await service.hasEverBeenReserved(ROOM_A)).toBe(true);
    }
    const lh = setup();
    seed(lh.store, {
      status: BookingStatus.PENDING_PAYMENT,
      holdExpiresAt: live,
    });
    expect(await lh.service.hasEverBeenReserved(ROOM_A)).toBe(true);

    const never = setup();
    seed(never.store, { status: BookingStatus.EXPIRED });
    seed(never.store, {
      status: BookingStatus.PENDING_PAYMENT,
      holdExpiresAt: stale,
    }); // lapsed, not yet flipped to Expired
    expect(await never.service.hasEverBeenReserved(ROOM_A)).toBe(false);
    expect(await setup().service.hasEverBeenReserved(ROOM_A)).toBe(false);
    seed(never.store, {
      status: BookingStatus.CONFIRMED,
      rooms: [{ roomId: new Types.ObjectId(ROOM_B) }],
    });
    expect(await never.service.hasEverBeenReserved(ROOM_A)).toBe(false); // other room's history
  });

  it('findBookedRooms: only blocking reservations of this hotel, with reference', async () => {
    const { service, store } = setup();
    const hotelId = new Types.ObjectId(HOTEL);
    seed(store, {
      hotelId,
      status: BookingStatus.CONFIRMED,
      reference: 'HB-1',
    });
    seed(store, {
      hotelId,
      status: BookingStatus.PENDING_PAYMENT,
      holdExpiresAt: live,
    });
    seed(store, {
      hotelId,
      status: BookingStatus.PENDING_PAYMENT,
      holdExpiresAt: stale,
    });
    seed(store, { hotelId, status: BookingStatus.CANCELLED });
    seed(store, {
      hotelId: new Types.ObjectId(),
      status: BookingStatus.CONFIRMED,
    }); // other hotel
    const out = await service.findBookedRooms(HOTEL, day(10), day(13));
    expect(out).toHaveLength(2);
    expect(out.map((o) => o.status).sort()).toEqual(
      [BookingStatus.CONFIRMED, BookingStatus.PENDING_PAYMENT].sort(),
    );
    expect(out.find((o) => o.status === BookingStatus.CONFIRMED)).toMatchObject(
      { roomId: ROOM_A, reference: 'HB-1' },
    );
    expect(
      out.find((o) => o.status === BookingStatus.PENDING_PAYMENT)?.reference,
    ).toBeUndefined();
    expect(await service.findBookedRooms(HOTEL, day(13), day(15))).toHaveLength(
      0,
    ); // starts at check-out day
  });

  it('findHotelReservations: paginated by 10, guest name, status filter', async () => {
    const { service, store } = setup();
    const hotelId = new Types.ObjectId(HOTEL);
    for (let i = 0; i < 12; i++) {
      seed(store, {
        hotelId,
        status: i < 2 ? BookingStatus.CANCELLED : BookingStatus.CONFIRMED,
        userId: { _id: new Types.ObjectId(), name: `Guest ${i}` },
        rooms: [
          {
            roomId: roomA,
            name: '101',
            type: 'Double',
            adults: 2,
            children: [],
          },
        ],
        nights: 3,
        totalPrice: 300,
        createdAt: new Date(),
      });
    }
    seed(store, {
      hotelId: new Types.ObjectId(),
      status: BookingStatus.CONFIRMED,
      userId: null,
    }); // other hotel
    const p1 = await service.findHotelReservations(HOTEL);
    expect(p1.data).toHaveLength(10);
    expect(p1.meta).toMatchObject({
      page: 1,
      limit: 10,
      total: 12,
      totalPages: 2,
    });
    expect(p1.data[0]).toMatchObject({
      guest: { name: 'Guest 0' },
      nights: 3,
      totalPrice: 300,
    });
    expect(p1.data[0].rooms[0]).toMatchObject({ roomId: ROOM_A, name: '101' });
    expect((await service.findHotelReservations(HOTEL, 2)).data).toHaveLength(
      2,
    );
    const cancelled = await service.findHotelReservations(
      HOTEL,
      1,
      BookingStatus.CANCELLED,
    );
    expect(cancelled.meta.total).toBe(2);
  });

  it('shows "Deleted user" when the guest no longer exists', async () => {
    const { service, store } = setup();
    seed(store, {
      hotelId: new Types.ObjectId(HOTEL),
      status: BookingStatus.CONFIRMED,
      userId: null,
      rooms: [
        { roomId: roomA, name: '101', type: 'Double', adults: 1, children: [] },
      ],
    });
    expect(
      (await service.findHotelReservations(HOTEL)).data[0].guest.name,
    ).toBe('Deleted user');
  });
});
