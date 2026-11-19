import { BadRequestException, ConflictException, ForbiddenException, Logger, NotFoundException } from '@nestjs/common';
import { Types } from 'mongoose';
import { BookingStatus, Role } from '../common/enums';
import { PaymentBookingType } from '../payments/enums/payment.enums';
import { HotelCancellationService } from './hotel-cancellation.service';

const USER = new Types.ObjectId();
const HOTEL = new Types.ObjectId();
const me = { id: String(USER), role: Role.USER } as any;
const stranger = { id: String(new Types.ObjectId()), role: Role.USER } as any;
const NOW = new Date('2026-12-01T12:00:00Z');
const inDays = (n: number) => new Date(Date.UTC(2026, 11, 1 + n)); // UTC midnight, n days after NOW's date

const TIERS = [
  { daysBefore: 7, refundPercentage: 100 },
  { daysBefore: 3, refundPercentage: 50 },
];

function setup(over: Partial<any> = {}, opts: { tiers?: any[]; race?: boolean; refundThrows?: boolean } = {}) {
  const booking: any = {
    _id: new Types.ObjectId(), userId: USER, hotelId: HOTEL, status: BookingStatus.CONFIRMED,
    checkIn: inDays(10), checkOut: inDays(12), totalPrice: 400, reference: 'HB-ABC', ...over,
  };
  const updateCalls: any[] = [];
  const bookingModel = {
    findById: () => ({ exec: async () => booking }),
    findOneAndUpdate: (filter: any, update: any) => {
      updateCalls.push({ filter, update });
      return { exec: async () => (opts.race ? null : { ...booking, ...update.$set }) };
    },
  };
  const policyModel = {
    findOne: () => ({ lean: () => ({ exec: async () => ({ cancellationTiers: opts.tiers ?? TIERS }) }) }),
  };
  const issueRefund = jest.fn(async (p: any) => {
    if (opts.refundThrows) throw new Error('No succeeded payment found');
    return { refund: { id: 'r1', status: 'Pending', amount: p.totalAmount } };
  });
  const notify = jest.fn(async () => null);
  const service = new HotelCancellationService(bookingModel as any, policyModel as any, {} as any, { createForUser: notify } as any);
  jest.spyOn(service as any, 'paymentsService').mockResolvedValue({ issueRefund });
  return { service, booking, updateCalls, issueRefund, notify };
}

describe('HotelCancellationService.preview', () => {
  it('uses the highest tier whose threshold is <= days remaining', async () => {
    const full = await setup({ checkIn: inDays(10) }).service.preview(String(new Types.ObjectId()), me, NOW);
    expect(full).toMatchObject({ daysRemaining: 9, refundPercentage: 100, refundAmount: 400 });
    const half = await setup({ checkIn: inDays(5) }).service.preview('a'.repeat(24), me, NOW);
    expect(half).toMatchObject({ refundPercentage: 50, refundAmount: 200 });
  });

  it('is 0% when no tier applies', async () => {
    const p = await setup({ checkIn: inDays(2) }).service.preview('a'.repeat(24), me, NOW);
    expect(p).toMatchObject({ refundPercentage: 0, refundAmount: 0 });
  });

  it('is 0% when the hotel has no tiers', async () => {
    const p = await setup({}, { tiers: [] }).service.preview('a'.repeat(24), me, NOW);
    expect(p.refundAmount).toBe(0);
  });
});

describe('HotelCancellationService rules', () => {
  const id = 'a'.repeat(24);
  it('404 for an invalid id', async () => {
    await expect(setup().service.cancel('nope', me, NOW)).rejects.toBeInstanceOf(NotFoundException);
  });
  it("403 for somebody else's reservation", async () => {
    await expect(setup().service.cancel(id, stranger, NOW)).rejects.toBeInstanceOf(ForbiddenException);
  });
  it.each([BookingStatus.PENDING_PAYMENT, BookingStatus.CANCELLED, BookingStatus.COMPLETED, BookingStatus.EXPIRED])(
    '400 when the status is %s',
    async (status) => {
      await expect(setup({ status }).service.cancel(id, me, NOW)).rejects.toBeInstanceOf(BadRequestException);
    },
  );
  it('400 once check-in has been reached', async () => {
    await expect(setup({ checkIn: new Date('2026-12-01T00:00:00Z') }).service.cancel(id, me, NOW)).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('HotelCancellationService.cancel', () => {
  const id = 'a'.repeat(24);

  it('cancels atomically, issues the refund from the tiers and notifies', async () => {
    const t = setup({ checkIn: inDays(10) });
    const res = await t.service.cancel(id, me, NOW);

    const call = t.updateCalls[0];
    expect(call.filter).toMatchObject({ status: BookingStatus.CONFIRMED }); // only a Confirmed one can flip
    expect(call.filter.checkIn.$gt).toEqual(NOW); // and only before check-in
    expect(call.update.$set).toMatchObject({ status: BookingStatus.CANCELLED, refundAmount: 400, refundPercentage: 100 });

    expect(t.issueRefund).toHaveBeenCalledWith(expect.objectContaining({
      bookingType: PaymentBookingType.HOTEL, totalAmount: 400, tiers: TIERS, userId: String(USER),
    }));
    expect(t.notify).toHaveBeenCalledTimes(1);
    expect(res).toMatchObject({ status: BookingStatus.CANCELLED, refundAmount: 400, refund: { id: 'r1' } });
    expect(res).not.toHaveProperty('refundWarning');
  });

  it('cancels without calling Stripe when the refund is 0', async () => {
    const t = setup({ checkIn: inDays(2) });
    const res = await t.service.cancel(id, me, NOW);
    expect(t.issueRefund).not.toHaveBeenCalled();
    expect(res).toMatchObject({ status: BookingStatus.CANCELLED, refundAmount: 0, refund: null });
    expect(t.notify).toHaveBeenCalledTimes(1);
  });

  it('409 when another request cancelled it first', async () => {
    const t = setup({}, { race: true });
    await expect(t.service.cancel(id, me, NOW)).rejects.toBeInstanceOf(ConflictException);
    expect(t.issueRefund).not.toHaveBeenCalled();
    expect(t.notify).not.toHaveBeenCalled();
  });

  it('keeps the cancellation and reports a warning if the refund cannot be issued', async () => {
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const t = setup({}, { refundThrows: true });
    const res: any = await t.service.cancel(id, me, NOW);
    expect(res.status).toBe(BookingStatus.CANCELLED);
    expect(res.refund).toBeNull();
    expect(res.refundWarning).toMatch(/No succeeded payment/);
  });
});
