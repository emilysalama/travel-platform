import { BadRequestException, NotFoundException } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Test, TestingModule } from '@nestjs/testing';
import { Types } from 'mongoose';
import type { AuthUser } from '../auth/auth-user.interface';
import { BookingStatus, Role } from '../common/enums';
import { FlightBooking } from '../flight-bookings/schemas/flight-booking.schema';
import { HotelBooking } from '../hotel-bookings/schemas/hotel-booking.schema';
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

  const hotelBookingModel = {
    findById: jest.fn(),
    updateOne: jest.fn(),
    findOneAndUpdate: jest.fn(),
  };

  const stripeService = {
    createPaymentIntent: jest.fn(),
    retrievePaymentIntent: jest.fn(),
    cancelPaymentIntent: jest.fn(),
    createRefund: jest.fn(),
    constructWebhookEvent: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();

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
        {
          provide: getModelToken(HotelBooking.name),
          useValue: hotelBookingModel,
        },
        { provide: StripeService, useValue: stripeService },
      ],
    }).compile();

    service = module.get<PaymentsService>(PaymentsService);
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

  it('confirms booking on payment_intent.succeeded webhook (PAY-01)', async () => {
    stripeService.constructWebhookEvent.mockReturnValue({
      type: 'payment_intent.succeeded',
      data: { object: { id: 'pi_test_123' } },
    });
    const save = jest.fn().mockResolvedValue(true);
    paymentModel.findOne.mockReturnValue({
      exec: jest.fn().mockResolvedValue({
        bookingType: PaymentBookingType.HOTEL,
        bookingId: new Types.ObjectId(bookingId),
        stripePaymentIntentId: 'pi_test_123',
        status: 'requires_payment_method',
        save,
      }),
    });
    hotelBookingModel.findOneAndUpdate.mockResolvedValue({
      status: BookingStatus.CONFIRMED,
    });

    const res = await service.handleWebhook(Buffer.from('{}'), 'sig_test');

    expect(res).toEqual({ received: true });
    expect(save).toHaveBeenCalled();
    const [filterArg, updateArg] = (
      hotelBookingModel.findOneAndUpdate.mock.calls as Array<
        [Record<string, unknown>, { $set: Record<string, unknown> }]
      >
    )[0];
    expect(filterArg).toEqual({
      _id: new Types.ObjectId(bookingId),
      status: BookingStatus.PENDING_PAYMENT,
    });
    expect(updateArg.$set.status).toBe(BookingStatus.CONFIRMED);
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
    expect(flightBookingModel.findOneAndUpdate).not.toHaveBeenCalled();
    expect(hotelBookingModel.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it('issues Stripe refund for positive refund amount and skips when 0% (PAY-03)', async () => {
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
  });
});
