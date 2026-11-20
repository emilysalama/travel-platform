import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { Types } from 'mongoose';
import { BookingStatus, Role } from '../common/enums';
import { ReviewsService } from './reviews.service';

const oid = () => new Types.ObjectId();
const USER = oid();
const HOTEL = oid();
const me = { id: String(USER), name: 'Mona', role: Role.USER } as any;
const other = { id: String(oid()), name: 'Omar', role: Role.USER } as any;
const admin = { id: String(oid()), name: 'Admin', role: Role.ADMIN } as any;
const NOW = new Date('2026-12-20T12:00:00Z');

interface Opts {
  booking?: any; exists?: boolean; dupOnCreate?: boolean;
  reviews?: any[]; users?: any[]; summaryRow?: any; hotelExists?: boolean;
}
function setup(o: Opts = {}) {
  const calls: any = { updateOne: [], find: [], aggregate: [], create: [], deleted: [] };
  const booking = o.booking === null ? null : {
    _id: oid(), userId: USER, hotelId: HOTEL, status: BookingStatus.COMPLETED, ...(o.booking ?? {}),
  };
  const bookingModel = {
    updateOne: (f: any, u: any) => { calls.updateOne.push({ f, u }); return { exec: async () => ({}) }; },
    findById: () => ({ lean: () => ({ exec: async () => booking }) }),
  };
  const reviewDoc = (r: any) => ({ ...r, _id: r._id ?? oid(), toObject() { return this; } });
  const reviewModel: any = {
    exists: () => ({ exec: async () => (o.exists ? { _id: 1 } : null) }),
    create: async (data: any) => {
      calls.create.push(data);
      if (o.dupOnCreate) throw Object.assign(new Error('dup'), { code: 11000 });
      return reviewDoc({ ...data, createdAt: NOW, updatedAt: NOW, hidden: false });
    },
    findById: (id: any) => ({ exec: async () => (o.reviews ?? []).find((r) => String(r._id) === String(id)) ?? null }),
    findByIdAndUpdate: (_id: any, u: any) => ({ lean: () => ({ exec: async () => ({ ...(o.reviews ?? [])[0], ...u.$set }) }) }),
    deleteOne: (f: any) => { calls.deleted.push(f); return { exec: async () => ({}) }; },
    find: (f: any) => {
      calls.find.push(f);
      const chain: any = { sort: () => chain, skip: () => chain, limit: () => chain, lean: () => chain, exec: async () => o.reviews ?? [] };
      return chain;
    },
    countDocuments: () => ({ exec: async () => (o.reviews ?? []).length }),
    aggregate: (p: any) => { calls.aggregate.push(p); return { exec: async () => (o.summaryRow ? [o.summaryRow] : []) }; },
    db: { collection: () => ({ find: () => ({ project: () => ({ toArray: async () => o.users ?? [] }) }) }) },
  };
  const hotelModel = { exists: () => ({ exec: async () => (o.hotelExists === false ? null : { _id: 1 }) }) };
  const service = new ReviewsService(reviewModel, bookingModel as any, hotelModel as any);
  return { service, calls, booking };
}
const id = 'a'.repeat(24);

describe('ReviewsService.create (HTL-23)', () => {
  it('lets the owner review a Completed reservation', async () => {
    const t = setup();
    const res = await t.service.create(String(t.booking!._id), { rating: 5, comment: 'Great' }, me, NOW);
    expect(t.calls.create[0]).toMatchObject({ rating: 5, comment: 'Great', userId: USER, hotelId: HOTEL });
    expect(res).toMatchObject({ rating: 5, comment: 'Great', reviewer: { name: 'Mona' }, isMine: true });
  });

  it('first completes a Confirmed stay whose check-out has passed', async () => {
    const t = setup();
    await t.service.create(String(t.booking!._id), { rating: 4 }, me, NOW);
    const { f, u } = t.calls.updateOne[0];
    expect(f.status).toBe(BookingStatus.CONFIRMED);
    expect(f.checkOut.$lt.toISOString()).toBe('2026-12-20T00:00:00.000Z');
    expect(u.$set.status).toBe(BookingStatus.COMPLETED);
  });

  it('403 for somebody else\'s reservation', async () => {
    await expect(setup().service.create(id, { rating: 3 }, other, NOW)).rejects.toBeInstanceOf(ForbiddenException);
  });

  it.each([BookingStatus.CONFIRMED, BookingStatus.PENDING_PAYMENT, BookingStatus.CANCELLED, BookingStatus.EXPIRED])(
    '400 while the reservation is %s',
    async (status) => {
      await expect(setup({ booking: { status } }).service.create(id, { rating: 3 }, me, NOW)).rejects.toBeInstanceOf(BadRequestException);
    },
  );

  it('409 when the reservation already has a review, also on a race', async () => {
    await expect(setup({ exists: true }).service.create(id, { rating: 3 }, me, NOW)).rejects.toBeInstanceOf(ConflictException);
    await expect(setup({ dupOnCreate: true }).service.create(id, { rating: 3 }, me, NOW)).rejects.toBeInstanceOf(ConflictException);
  });

  it('404 for a bad id or a missing reservation', async () => {
    await expect(setup().service.create('nope', { rating: 3 }, me, NOW)).rejects.toBeInstanceOf(NotFoundException);
    await expect(setup({ booking: null }).service.create(id, { rating: 3 }, me, NOW)).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('ReviewsService.update / remove', () => {
  const review = { _id: oid(), userId: USER, hotelId: HOTEL, bookingId: oid(), rating: 3, comment: 'ok', createdAt: NOW, updatedAt: NOW };

  it('the author edits rating and comment', async () => {
    const t = setup({ reviews: [review] });
    const res = await t.service.update(String(review._id), { rating: 5, comment: 'Better' }, me);
    expect(res).toMatchObject({ rating: 5, comment: 'Better' });
  });
  it('400 when nothing is provided', async () => {
    await expect(setup({ reviews: [review] }).service.update(String(review._id), {}, me)).rejects.toBeInstanceOf(BadRequestException);
  });
  it('403 for somebody else, 404 when missing', async () => {
    const t = setup({ reviews: [review] });
    await expect(t.service.update(String(review._id), { rating: 1 }, other)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(t.service.remove(String(review._id), other)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(t.service.remove(id, me)).rejects.toBeInstanceOf(NotFoundException);
    await expect(t.service.update('nope', { rating: 1 }, me)).rejects.toBeInstanceOf(NotFoundException);
  });
  it('the author deletes their review', async () => {
    const t = setup({ reviews: [review] });
    const res = await t.service.remove(String(review._id), me);
    expect(res).toEqual({ id: String(review._id), deleted: true });
    expect(t.calls.deleted).toEqual([{ _id: review._id }]);
  });
});

describe('ReviewsService.listForHotel (HTL-24)', () => {
  const U1 = oid(); const U2 = oid();
  const r1 = { _id: oid(), userId: U1, hotelId: HOTEL, bookingId: oid(), rating: 5, comment: 'Lovely', hidden: false, createdAt: NOW, updatedAt: NOW };
  const r2 = { _id: oid(), userId: U2, hotelId: HOTEL, bookingId: oid(), rating: 4, comment: 'Fine', hidden: true, createdAt: NOW, updatedAt: NOW };
  const users = [{ _id: U1, name: 'Sara', status: 'active' }, { _id: U2, name: 'Old Name', status: 'deactivated' }];
  const q: any = { page: 1 };

  it('shows reviewer names, "Deleted user" for deactivated accounts, and the summary', async () => {
    const t = setup({ reviews: [r1, r2], users, summaryRow: { average: 4.46, count: 7 } });
    const res = await t.service.listForHotel(String(HOTEL), q, undefined);
    expect(res.data.map((r: any) => r.reviewer.name)).toEqual(['Sara', 'Deleted user']);
    expect(res.summary).toEqual({ averageRating: 4.5, ratingCount: 7 });
    expect(res.meta.total).toBe(2);
  });

  it('summary is null / 0 when there are no reviews', async () => {
    const res = await setup().service.listForHotel(String(HOTEL), q);
    expect(res.summary).toEqual({ averageRating: null, ratingCount: 0 });
  });

  it('the average ignores hidden reviews', async () => {
    const t = setup({ reviews: [r1] });
    await t.service.listForHotel(String(HOTEL), q);
    expect(t.calls.aggregate[0][0].$match.hidden).toEqual({ $ne: true });
  });

  it('guests only see visible reviews', async () => {
    const t = setup({ reviews: [r1] });
    await t.service.listForHotel(String(HOTEL), q, undefined);
    expect(t.calls.find[0].$or).toEqual([{ hidden: { $ne: true } }]);
  });

  it('a signed-in user also sees their own hidden review', async () => {
    const t = setup({ reviews: [r1] });
    await t.service.listForHotel(String(HOTEL), q, me);
    expect(t.calls.find[0].$or).toEqual([{ hidden: { $ne: true } }, { userId: USER }]);
  });

  it('admins see everything and the hidden flag', async () => {
    const t = setup({ reviews: [r1, r2], users });
    const res = await t.service.listForHotel(String(HOTEL), q, admin);
    expect(t.calls.find[0].$or).toBeUndefined();
    expect(res.data[1]).toMatchObject({ hidden: true });
  });

  it('marks the viewer\'s own review', async () => {
    const mine = { ...r1, userId: USER };
    const res = await setup({ reviews: [mine], users: [{ _id: USER, name: 'Mona', status: 'active' }] }).service.listForHotel(String(HOTEL), q, me);
    expect(res.data[0].isMine).toBe(true);
  });

  it('404 for an unknown hotel or bad id', async () => {
    await expect(setup({ hotelExists: false }).service.listForHotel(String(HOTEL), q)).rejects.toBeInstanceOf(NotFoundException);
    await expect(setup().service.listForHotel('nope', q)).rejects.toBeInstanceOf(NotFoundException);
  });
});
