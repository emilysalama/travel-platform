import { getConnectionToken, getModelToken } from '@nestjs/mongoose';
import { Test, TestingModule } from '@nestjs/testing';
import { Types } from 'mongoose';
import { FlightBooking } from '../flight-bookings/schemas/flight-booking.schema';
import { Flight } from '../flights/schemas/flight.schema';
import { HotelBookingsService } from '../hotel-bookings/hotel-bookings.service';
import { HotelBooking } from '../hotel-bookings/schemas/hotel-booking.schema';
import { NotificationsService } from '../notifications/notifications.service';
import { NotificationType } from '../notifications/schemas/notification.schema';
import {
  PaymentBookingType,
  RefundReason,
  RefundStatus,
} from './enums/payment.enums';
import { PaymentsService } from './payments.service';
import { Payment } from './schemas/payment.schema';
import { PolicyAcceptance } from './schemas/policy-acceptance.schema';
import { Refund } from './schemas/refund.schema';
import { StripeService } from './stripe.service';
import { allocateRefund } from './utils/refund-allocation';

describe('Refunds for changed flight bookings (FLT-27, PAY-03)', () => {
  let service: PaymentsService;

  const userId = new Types.ObjectId().toString();
  const bookingId = new Types.ObjectId().toString();
  const originalId = new Types.ObjectId();
  const diffId = new Types.ObjectId();

  const query = <T>(value: T) => ({
    lean: jest.fn().mockReturnThis(),
    sort: jest.fn().mockReturnThis(),
    exec: jest.fn().mockResolvedValue(value),
  });

  const original = {
    _id: originalId,
    stripePaymentIntentId: 'pi_original',
    amount: 400,
    currency: 'USD',
  };
  const difference = {
    _id: diffId,
    stripePaymentIntentId: 'pi_difference',
    amount: 100,
    currency: 'USD',
  };

  const paymentModel = {
    find: jest.fn(),
    findOne: jest.fn(),
    create: jest.fn(),
    exists: jest.fn(),
  };
  const refundModel = { find: jest.fn(), create: jest.fn() };
  const stripeService = { createRefund: jest.fn() };
  const notificationsService = { createForUser: jest.fn() };

  const makeRefundDoc = (doc: Record<string, unknown>) => ({
    _id: new Types.ObjectId(),
    ...doc,
    save: jest.fn().mockResolvedValue(true),
  });

  beforeEach(async () => {
    jest.clearAllMocks();
    notificationsService.createForUser.mockResolvedValue({});
    refundModel.find.mockReturnValue(query([]));
    refundModel.create.mockImplementation((doc: Record<string, unknown>) =>
      Promise.resolve(makeRefundDoc(doc)),
    );
    let n = 0;
    stripeService.createRefund.mockImplementation(() =>
      Promise.resolve({ id: `re_${++n}`, status: 'succeeded' }),
    );

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PaymentsService,
        { provide: getModelToken(Payment.name), useValue: paymentModel },
        { provide: getModelToken(Refund.name), useValue: refundModel },
        { provide: getModelToken(PolicyAcceptance.name), useValue: {} },
        { provide: getModelToken(FlightBooking.name), useValue: {} },
        { provide: getModelToken(Flight.name), useValue: {} },
        { provide: getModelToken(HotelBooking.name), useValue: {} },
        { provide: getConnectionToken(), useValue: { models: {} } },
        { provide: StripeService, useValue: stripeService },
        { provide: HotelBookingsService, useValue: {} },
        { provide: NotificationsService, useValue: notificationsService },
      ],
    }).compile();

    service = module.get(PaymentsService);
  });

  it('allocateRefund splits over payments and respects earlier refunds', () => {
    const payments = [
      { id: 'a', amount: 400 },
      { id: 'b', amount: 100 },
    ];
    expect(allocateRefund(payments, new Map(), 500)).toEqual({
      parts: [
        { paymentId: 'a', amount: 400 },
        { paymentId: 'b', amount: 100 },
      ],
      unallocated: 0,
    });
    expect(allocateRefund(payments, new Map([['a', 150]]), 300)).toEqual({
      parts: [
        { paymentId: 'a', amount: 250 },
        { paymentId: 'b', amount: 50 },
      ],
      unallocated: 0,
    });
    expect(allocateRefund(payments, new Map(), 600).unallocated).toBe(100);
  });

  it('refunds a hotel booking from its single payment exactly as before', async () => {
    paymentModel.findOne.mockReturnValue(query(original));

    const result = await service.issueRefund({
      bookingType: PaymentBookingType.HOTEL,
      bookingId,
      userId,
      totalAmount: 400,
      eventDate: new Date(Date.now() + 30 * 86400000),
      tiers: [],
      isProviderCancellation: true,
    });

    expect(paymentModel.find).not.toHaveBeenCalled();
    expect(stripeService.createRefund).toHaveBeenCalledTimes(1);
    expect(stripeService.createRefund).toHaveBeenCalledWith({
      paymentIntentId: 'pi_original',
      amountMajorUnits: 400,
    });
    expect(result.refund?.status).toBe(RefundStatus.REFUNDED);
  });

  it('refunds an unchanged flight booking from its single payment exactly as before', async () => {
    paymentModel.findOne.mockReturnValue(query(original));
    paymentModel.find.mockReturnValue(query([]));

    const result = await service.issueRefund({
      bookingType: PaymentBookingType.FLIGHT,
      bookingId,
      userId,
      totalAmount: 400,
      eventDate: new Date(Date.now() + 30 * 86400000),
      tiers: [{ daysBefore: 7, refundPercentage: 50 }],
    });

    expect(stripeService.createRefund).toHaveBeenCalledTimes(1);
    expect(stripeService.createRefund).toHaveBeenCalledWith({
      paymentIntentId: 'pi_original',
      amountMajorUnits: 200,
    });
    expect(result.refund?.stripeRefundId).toBe('re_1');
    expect(result.refund?.status).toBe(RefundStatus.REFUNDED);
  });

  it('splits a 100% cancellation after an upgrade over both payments', async () => {
    paymentModel.findOne.mockReturnValue(query(original));
    paymentModel.find.mockReturnValue(query([difference]));

    const result = await service.issueRefund({
      bookingType: PaymentBookingType.FLIGHT,
      bookingId,
      userId,
      totalAmount: 500,
      eventDate: new Date(Date.now() + 30 * 86400000),
      tiers: [],
      isProviderCancellation: true,
    });

    expect(stripeService.createRefund).toHaveBeenNthCalledWith(1, {
      paymentIntentId: 'pi_original',
      amountMajorUnits: 400,
    });
    expect(stripeService.createRefund).toHaveBeenNthCalledWith(2, {
      paymentIntentId: 'pi_difference',
      amountMajorUnits: 100,
    });
    expect(result.refundAmount).toBe(500);
    expect(result.refund?.amount).toBe(500);
    expect(result.refund?.status).toBe(RefundStatus.REFUNDED);
  });

  it('marks the refund Failed instead of over-refunding when payments cannot cover it', async () => {
    paymentModel.findOne.mockReturnValue(query(original));
    paymentModel.find.mockReturnValue(query([difference]));
    refundModel.find.mockReturnValue(
      query([
        { paymentId: originalId, amount: 300, status: RefundStatus.REFUNDED },
      ]),
    );

    const result = await service.issueRefund({
      bookingType: PaymentBookingType.FLIGHT,
      bookingId,
      userId,
      totalAmount: 500,
      eventDate: new Date(Date.now() + 30 * 86400000),
      tiers: [],
      isProviderCancellation: true,
    });

    expect(stripeService.createRefund).not.toHaveBeenCalled();
    expect(result.refund?.status).toBe(RefundStatus.FAILED);
  });

  it('records and refunds a cheaper-flight change with a formatted notification', async () => {
    paymentModel.find.mockReturnValue(query([original]));

    const result = await service.issueFlightChangeRefund({
      bookingId,
      userId,
      amount: 100,
      bookingReference: 'FB-ABC123',
    });

    expect(refundModel.create).toHaveBeenCalledWith(
      expect.objectContaining({
        paymentId: originalId,
        amount: 100,
        reason: RefundReason.FLIGHT_CHANGE,
      }),
    );
    expect(stripeService.createRefund).toHaveBeenCalledWith({
      paymentIntentId: 'pi_original',
      amountMajorUnits: 100,
    });
    expect(result.status).toBe(RefundStatus.REFUNDED);
    expect(notificationsService.createForUser).toHaveBeenCalledWith(
      expect.objectContaining({
        type: NotificationType.REFUND,
        title: 'Refund update',
        message:
          'A refund of $100.00 for your flight change (FB-ABC123) is Refunded.',
      }),
    );
  });

  it('stores a fare-difference payment as a succeeded flight payment', async () => {
    paymentModel.create.mockImplementation((doc: Record<string, unknown>) =>
      Promise.resolve(doc),
    );
    paymentModel.exists.mockResolvedValue(null);

    await service.recordFlightChangePayment({
      bookingId,
      userId,
      paymentIntentId: 'pi_difference',
      amount: 100,
      currency: 'usd',
    });

    expect(paymentModel.create).toHaveBeenCalledWith(
      expect.objectContaining({
        bookingType: PaymentBookingType.FLIGHT,
        stripePaymentIntentId: 'pi_difference',
        amount: 100,
        currency: 'USD',
        status: 'succeeded',
      }),
    );
    expect(await service.isPaymentIntentRecorded('pi_x')).toBe(false);
  });
});
