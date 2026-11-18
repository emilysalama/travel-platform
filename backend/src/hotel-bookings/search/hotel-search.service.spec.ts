import { Types } from 'mongoose';
import { BookingStatus } from '../../common/enums';
import { HotelSearchService } from './hotel-search.service';

const oid = () => new Types.ObjectId();
const day = (offset: number) => {
  const t = new Date();
  return new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate() + offset));
};
const iso = (d: Date) => d.toISOString().slice(0, 10);

const CHECK_IN = day(30);
const CHECK_OUT = day(33); // 3 nights

// fake Mongoose models: each find()/aggregate() returns what the test prepared
const fake = (rows: any[]) => ({
  find: () => ({ lean: () => ({ exec: async () => rows }) }),
  findOne: () => ({ lean: () => ({ exec: async () => rows[0] ?? null }) }),
  aggregate: () => ({ exec: async () => rows }),
});

interface World {
  hotels: any[]; rooms: any[]; ranges: any[]; bookings: any[]; ratings: any[];
}
const build = (w: World) =>
  new HotelSearchService(
    fake(w.hotels) as any, fake(w.rooms) as any, fake(w.ranges) as any,
    fake(w.bookings) as any, fake(w.ratings) as any,
  );

const hotel = (name: string) => ({ _id: oid(), name, address: 'x', city: 'Cairo', country: 'Egypt', starClass: 4, photos: [], amenities: [] });
const room = (h: any, name: string, occ: number, price: number) =>
  ({ _id: oid(), hotelId: h._id, name, type: 'Double', numberOfBeds: 1, maxOccupancy: occ, pricePerNight: price, isActive: true });
const open = (r: any) => ({ roomId: r._id, startDate: day(1), endDate: day(90), status: 'Available' });

const query = (over: any = {}) => ({
  destination: 'Cairo', checkIn: iso(CHECK_IN), checkOut: iso(CHECK_OUT),
  guests: 2, rooms: 1, sortBy: 'price', order: 'asc', page: 1, ...over,
});

describe('HotelSearchService.search', () => {
  const A = hotel('Alpha'); const B = hotel('Beta'); const C = hotel('Gamma');
  const a1 = room(A, 'A1', 2, 100); const a2 = room(A, 'A2', 4, 150);
  const b1 = room(B, 'B1', 2, 60);
  const c1 = room(C, 'C1', 2, 200);
  const world = (): World => ({
    hotels: [A, B, C], rooms: [a1, a2, b1, c1], ranges: [a1, a2, b1, c1].map(open),
    bookings: [], ratings: [
      { _id: A._id, average: 4.6, count: 10 },
      { _id: B._id, average: 3.2, count: 4 },
    ],
  });

  it('lists hotels with their cheapest free room, sorted by price', async () => {
    const res = await build(world()).search(query() as any);
    expect(res.data.map((h) => h.name)).toEqual(['Beta', 'Alpha', 'Gamma']);
    expect(res.data[1]).toMatchObject({ pricePerNight: 100, availableRooms: 2, averageRating: 4.6, ratingCount: 10 });
    expect(res.data[2].averageRating).toBeNull();
    expect(res.meta.total).toBe(3);
  });

  it('drops a room with a Confirmed reservation, and the hotel if none are left', async () => {
    const w = world();
    w.bookings = [{ status: BookingStatus.CONFIRMED, rooms: [{ roomId: b1._id }] }];
    const res = await build(w).search(query() as any);
    expect(res.data.map((h) => h.name)).toEqual(['Alpha', 'Gamma']);
  });

  it('counts a live hold but ignores an expired one', async () => {
    const w = world();
    w.bookings = [
      { status: BookingStatus.PENDING_PAYMENT, holdExpiresAt: new Date(Date.now() + 5 * 60000), rooms: [{ roomId: b1._id }] },
      { status: BookingStatus.PENDING_PAYMENT, holdExpiresAt: new Date(Date.now() - 5 * 60000), rooms: [{ roomId: c1._id }] },
    ];
    const res = await build(w).search(query() as any);
    expect(res.data.map((h) => h.name)).toEqual(['Alpha', 'Gamma']);
  });

  it('a room without Available coverage or with a Blocked range is not free', async () => {
    const w = world();
    w.ranges = [open(a1), open(a2), { roomId: b1._id, startDate: day(31), endDate: day(32), status: 'Blocked' }, open(b1)];
    const res = await build(w).search(query() as any);
    expect(res.data.map((h) => h.name)).toEqual(['Alpha']); // Beta blocked, Gamma no ranges
  });

  it('checks guests against combined capacity of the requested number of rooms', async () => {
    const res = await build(world()).search(query({ guests: 5, rooms: 2 }) as any);
    expect(res.data.map((h) => h.name)).toEqual(['Alpha']); // 4 + 2 = 6 >= 5, others have 1 room
  });

  it('filters by inclusive price range', async () => {
    const res = await build(world()).search(query({ minPrice: 100, maxPrice: 150 }) as any);
    expect(res.data.map((h) => h.name)).toEqual(['Alpha']);
  });

  it('min rating excludes unrated hotels', async () => {
    const res = await build(world()).search(query({ minRating: 3 }) as any);
    expect(res.data.map((h) => h.name)).toEqual(['Beta', 'Alpha']);
  });

  it('sorts by rating, unrated last in both directions', async () => {
    const desc = await build(world()).search(query({ sortBy: 'rating', order: 'desc' }) as any);
    expect(desc.data.map((h) => h.name)).toEqual(['Alpha', 'Beta', 'Gamma']);
    const asc = await build(world()).search(query({ sortBy: 'rating', order: 'asc' }) as any);
    expect(asc.data.map((h) => h.name)).toEqual(['Beta', 'Alpha', 'Gamma']);
  });

  it('rejects bad input before touching the database', async () => {
    const s = build(world());
    await expect(s.search(query({ checkOut: iso(CHECK_IN) }) as any)).rejects.toThrow();
    await expect(s.search(query({ checkIn: iso(day(-2)), checkOut: iso(day(1)) }) as any)).rejects.toThrow();
    await expect(s.search(query({ minPrice: 200, maxPrice: 100 }) as any)).rejects.toThrow();
  });

  it('returns an empty page when no hotel matches the destination', async () => {
    const w = world(); w.hotels = [];
    const res = await build(w).search(query() as any);
    expect(res).toEqual({ data: [], meta: { page: 1, limit: 10, total: 0, totalPages: 0 } });
  });
});

describe('HotelSearchService.availableRooms', () => {
  const A = hotel('Alpha');
  const a1 = room(A, 'A1', 2, 100); const a2 = room(A, 'A2', 4, 50);
  const mk = (bookings: any[] = []) => build({ hotels: [A], rooms: [a1, a2], ranges: [a1, a2].map(open), bookings, ratings: [] });

  it('lists free rooms cheapest first with the total stay price', async () => {
    const res = await mk().availableRooms(String(A._id), query() as any);
    expect(res.data.map((r) => [r.name, r.pricePerNight, r.totalPrice])).toEqual([['A2', 50, 150], ['A1', 100, 300]]);
    expect(res.stay.nights).toBe(3);
  });

  it('leaves out reserved rooms', async () => {
    const res = await mk([{ status: BookingStatus.CONFIRMED, rooms: [{ roomId: a2._id }] }]).availableRooms(String(A._id), query() as any);
    expect(res.data.map((r) => r.name)).toEqual(['A1']);
  });

  it('404 for a bad id or an unknown hotel', async () => {
    await expect(mk().availableRooms('nope', query() as any)).rejects.toThrow('Hotel not found');
    const none = build({ hotels: [], rooms: [], ranges: [], bookings: [], ratings: [] });
    await expect(none.availableRooms(String(A._id), query() as any)).rejects.toThrow();
  });
});
