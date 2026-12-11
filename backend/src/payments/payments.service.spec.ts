import { BadRequestException, NotFoundException } from '@nestjs/common';
import { getConnectionToken, getModelToken } from '@nestjs/mongoose';
import { Test, TestingModule } from '@nestjs/testing';
import { Types } from 'mongoose';
import type { AuthUser } from '../auth/auth-user.interface';
import { BookingStatus, Role } from '../common/enums';
import { FlightBooking } from '../flight-bookings/schemas/flight-booking.schema';
import { Flight } from '../flights/schemas/flight.schema';
import { HotelBookingsService } from '../hotel-bookings/hotel-bookings.service';
import { HotelBooking } from '../hotel-bookings/schemas/hotel-booking.schema';
import { NotificationsService } from '../notifications/notifications.service';
import { NotificationType } from '../notifications/schemas/notification.schema';
import { PaymentBookingType, RefundStatus } from './enums/payment.enums';
import { PaymentsService } from './payments.service';
import { Payment } from './schemas/payment.schema';
import { PolicyAcceptance } from './schemas/policy-acceptance.schema';
import { Refund } from './schemas/refund.schema';
import { StripeService } from './stripe.service';

describe('PaymentsService', () => {
  let service: PaymentsService;

  const userId = new Types.ObjectId().toString();
  const otherUserId = new Types.ObjectId().toString();
  const bookingId = new Types.ObjectId().toString();

  const traveler: AuthUser = {
    id: userId,
    name: 'Test Traveler',
    email: 'traveler@test.com',
    role: Role.USER,
    mustChangePassword: false,
  };

  const otherUser: AuthUser = {
    ...traveler,
    id: otherUserId,
    email: 'other@test.com',
  };

  const makeQuery = <T>(value: T) => ({
    lean: jest.fn().mockReturnThis(),
    sort: jest.fn().mockReturnThis(),
    exec: jest.fn().mockResolvedValue(value),
  });

  const paymentModel = {
    find: jest.fn(),
    findById: jest.fn(),
    findOne: jest.fn(),
    create: jest.fn(),
    updateOne: jest.fn(),
  };

  const refundModel = {
    findById: jest.fn(),
    findOne: jest.fn(),
    create: jest.fn(),
    updateOne: jest.fn(),
  };

  const policyAcceptanceModel = {
    findOne: jest.fn(),
    findOneAndUpdate: jest.fn(),
  };

  const flightBookingModel = {
    findById: jest.fn(),
    updateOne: jest.fn(),
    findOneAndUpdate: jest.fn(),
  };

  const flightModel = {
    find: jest.fn(),
  };

  const hotelBookingModel = {
    findById: jest.fn(),
    updateOne: jest.fn(),
    findOneAndUpdate: jest.fn(),
  };

  const connection = {
    models: {} as Record<string, unknown>,
  };

  const stripeService = {
    createPaymentIntent: jest.fn(),
    retrievePaymentIntent: jest.fn(),
    cancelPaymentIntent: jest.fn(),
    createRefund: jest.fn(),
    constructWebhookEvent: jest.fn(),
  };

  const hotelBookingsService = {
    confirmBooking: jest.fn(),
  };

  const notificationsService = {
    createForUser: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    notificationsService.createForUser.mockResolvedValue({});
    // FLT-27: no extra fare-difference payments unless a test adds them
    paymentModel.find.mockReturnValue(makeQuery([]));

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PaymentsService,
        { provide: getModelToken(Payment.name), useValue: paymentModel },
        { provide: getModelToken(Refund.name), useValue: refundModel },
        {
          provide: getModelToken(PolicyAcceptance.name),
          useValue: policyAcceptanceModel,
        },
        {
          provide: getModelToken(FlightBooking.name),
          useValue: flightBookingModel,
        },
        { provide: getModelToken(Flight.name), useValue: flightModel },
        {
          provide: getModelToken(HotelBooking.name),
          useValue: hotelBookingModel,
        },
        { provide: getConnectionToken(), useValue: connection },
        { provide: StripeService, useValue: stripeService },
        { provide: HotelBookingsService, useValue: hotelBookingsService },
        { provide: NotificationsService, useValue: notificationsService },
      ],
    }).compile();

    service = module.get<PaymentsService>(PaymentsService);
  });

  it('loads real cancellation tiers and baggage allowance for a flight booking (PAY-02)', async () => {
    const flightId = new Types.ObjectId();
    flightBookingModel.findById.mockReturnValue(
      makeQuery({
        _id: new Types.ObjectId(bookingId),
        user: new Types.ObjectId(userId),
        status: BookingStatus.PENDING_PAYMENT,
        totalAmount: 450,
        currency: 'USD',
        expiresAt: new Date(Date.now() + 5 * 60_000),
        segments: [{ flightId, cabinClass: 'Economy' }],
      }),
    );
    policyAcceptanceModel.findOne.mockReturnValue(makeQuery(null));
    flightModel.find.mockReturnValue(
      makeQuery([
        {
          _id: flightId,
          flightNumber: 'CA101',
          cabins: [
            {
              cabinClass: 'Economy',
              freeBaggageCount: 1,
              baggageMaxWeightKg: 23,
            },
          ],
          extraBagPrice: 40,
          maxExtraBagsPerPassenger: 2,
          cancellationPolicy: [
            { daysBeforeDeparture: 2, refundPercentage: 25 },
            { daysBeforeDeparture: 7, refundPercentage: 80 },
          ],
        },
      ]),
    );

    const res = await service.getBookingPolicies(
      PaymentBookingType.FLIGHT,
      bookingId,
      traveler,
    );

    expect(res.accepted).toBe(false);
    expect(res.policies).toMatchObject({
      cancellationTiers: [
        { daysBefore: 7, refundPercentage: 80 },
        { daysBefore: 2, refundPercentage: 25 },
      ],
      baggagePolicy: {
        cabinClass: 'Economy',
        freeBaggageCount: 1,
        baggageMaxWeightKg: 23,
        extraBagPrice: 40,
        maxExtraBagsPerPassenger: 2,
      },
    });
  });

  it('blocks createPayment when policies have not been accepted (PAY-02)', async () => {
    flightBookingModel.findById.mockReturnValue(
      makeQuery({
        _id: new Types.ObjectId(bookingId),
        user: new Types.ObjectId(userId),
        status: BookingStatus.PENDING_PAYMENT,
        totalAmount: 450,
        currency: 'USD',
        expiresAt: new Date(Date.now() + 5 * 60_000),
        bookingReference: 'FB-123456',
        segments: [],
      }),
    );
    policyAcceptanceModel.findOne.mockReturnValue(makeQuery(null));

    await expect(
      service.createPayment(
        { bookingType: PaymentBookingType.FLIGHT, bookingId },
        traveler,
      ),
    ).rejects.toThrow(BadRequestException);
    expect(stripeService.createPaymentIntent).not.toHaveBeenCalled();
  });

  it('blocks createPayment when booking hold has expired (PAY-01)', async () => {
    flightBookingModel.findById.mockReturnValue(
      makeQuery({
        _id: new Types.ObjectId(bookingId),
        user: new Types.ObjectId(userId),
        status: BookingStatus.PENDING_PAYMENT,
        totalAmount: 450,
        currency: 'USD',
        expiresAt: new Date(Date.now() - 10_000),
        segments: [],
      }),
    );

    await expect(
      service.createPayment(
        { bookingType: PaymentBookingType.FLIGHT, bookingId },
        traveler,
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('denies access when another user tries to pay for someone else’s booking (ACC-11)', async () => {
    flightBookingModel.findById.mockReturnValue(
      makeQuery({
        _id: new Types.ObjectId(bookingId),
        user: new Types.ObjectId(userId),
        status: BookingStatus.PENDING_PAYMENT,
        totalAmount: 450,
        currency: 'USD',
        expiresAt: new Date(Date.now() + 5 * 60_000),
        segments: [],
      }),
    );

    await expect(
      service.createPayment(
        { bookingType: PaymentBookingType.FLIGHT, bookingId },
        otherUser,
      ),
    ).rejects.toThrow(NotFoundException);
  });

  it('creates PaymentIntent and stores only allowed payment fields when valid (PAY-01)', async () => {
    flightBookingModel.findById.mockReturnValue(
      makeQuery({
        _id: new Types.ObjectId(bookingId),
        user: new Types.ObjectId(userId),
        status: BookingStatus.PENDING_PAYMENT,
        totalAmount: 450,
        currency: 'USD',
        expiresAt: new Date(Date.now() + 5 * 60_000),
        policyAcceptedAt: new Date(),
        segments: [],
      }),
    );
    policyAcceptanceModel.findOne.mockReturnValue(
      makeQuery({ acceptedAt: new Date() }),
    );
    paymentModel.findOne.mockReturnValue(makeQuery(null));
    stripeService.createPaymentIntent.mockResolvedValue({
      id: 'pi_test_123',
      status: 'requires_payment_method',
      client_secret: 'pi_test_123_secret_abc',
    });
    const createdId = new Types.ObjectId();
    paymentModel.create.mockResolvedValue({
      _id: createdId,
      bookingType: PaymentBookingType.FLIGHT,
      bookingId: new Types.ObjectId(bookingId),
      stripePaymentIntentId: 'pi_test_123',
      amount: 450,
      currency: 'USD',
      status: 'requires_payment_method',
    });

    const result = await service.createPayment(
      { bookingType: PaymentBookingType.FLIGHT, bookingId },
      traveler,
    );

    expect(result.clientSecret).toBe('pi_test_123_secret_abc');
    const createdPayload = (
      paymentModel.create.mock.calls as Array<[Record<string, unknown>]>
    )[0][0];
    expect(createdPayload).not.toHaveProperty('clientSecret');
  });

  it('confirms hotel booking via HotelBookingsService and notifies user on webhook (PAY-01)', async () => {
    stripeService.constructWebhookEvent.mockReturnValue({
      type: 'payment_intent.succeeded',
      data: { object: { id: 'pi_test_123' } },
    });
    const save = jest.fn().mockResolvedValue(true);
    paymentModel.findOne.mockReturnValue({
      exec: jest.fn().mockResolvedValue({
        bookingType: PaymentBookingType.HOTEL,
        bookingId: new Types.ObjectId(bookingId),
        userId: new Types.ObjectId(userId),
        amount: 300,
        currency: 'USD',
        stripePaymentIntentId: 'pi_test_123',
        status: 'requires_payment_method',
        save,
      }),
    });
    hotelBookingsService.confirmBooking.mockResolvedValue({
      status: BookingStatus.CONFIRMED,
      reference: 'HB-TEST12',
    });

    const res = await service.handleWebhook(Buffer.from('{}'), 'sig_test');

    expect(res).toEqual({ received: true });
    expect(save).toHaveBeenCalled();
    expect(hotelBookingsService.confirmBooking).toHaveBeenCalledWith(bookingId);
    expect(notificationsService.createForUser).toHaveBeenCalledWith(
      expect.objectContaining({
        type: NotificationType.BOOKING_CONFIRMED,
      }),
    );
  });

  it('marks payment failed on payment_intent.payment_failed without confirming booking', async () => {
    stripeService.constructWebhookEvent.mockReturnValue({
      type: 'payment_intent.payment_failed',
      data: { object: { id: 'pi_test_123' } },
    });

    await service.handleWebhook(Buffer.from('{}'), 'sig_test');

    expect(paymentModel.updateOne).toHaveBeenCalledWith(
      { stripePaymentIntentId: 'pi_test_123', status: { $ne: 'succeeded' } },
      { $set: { status: 'failed' } },
    );
    expect(hotelBookingsService.confirmBooking).not.toHaveBeenCalled();
    expect(flightBookingModel.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it('issues Stripe refund and sends refund notification when refund > 0 (PAY-03)', async () => {
    const zeroResult = await service.issueRefund({
      bookingType: PaymentBookingType.FLIGHT,
      bookingId,
      userId,
      totalAmount: 400,
      eventDate: new Date(Date.now() + 12 * 60 * 60 * 1000),
      tiers: [{ daysBefore: 2, refundPercentage: 50 }],
    });
    expect(zeroResult.refundRequired).toBe(false);
    expect(stripeService.createRefund).not.toHaveBeenCalled();

    const paymentId = new Types.ObjectId();
    paymentModel.findOne.mockReturnValue({
      exec: jest.fn().mockResolvedValue({
        _id: paymentId,
        stripePaymentIntentId: 'pi_paid_123',
        currency: 'USD',
      }),
    });
    const refundSave = jest.fn().mockResolvedValue(true);
    const refundDoc = {
      _id: new Types.ObjectId(),
      amount: 200,
      currency: 'USD',
      status: RefundStatus.PENDING,
      stripeRefundId: undefined as string | undefined,
      save: refundSave,
    };
    refundModel.create.mockResolvedValue(refundDoc);
    stripeService.createRefund.mockResolvedValue({
      id: 're_test_123',
      status: 'succeeded',
    });

    const paidResult = await service.issueRefund({
      bookingType: PaymentBookingType.FLIGHT,
      bookingId,
      userId,
      totalAmount: 400,
      eventDate: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000),
      tiers: [{ daysBefore: 2, refundPercentage: 50 }],
    });

    expect(paidResult.refundRequired).toBe(true);
    expect(paidResult.refundAmount).toBe(200);
    expect(refundDoc.status).toBe(RefundStatus.REFUNDED);
    expect(refundDoc.stripeRefundId).toBe('re_test_123');
    expect(notificationsService.createForUser).toHaveBeenCalledWith(
      expect.objectContaining({
        type: NotificationType.REFUND,
      }),
    );
  });
});
