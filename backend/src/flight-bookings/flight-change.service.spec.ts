import { BadRequestException, ConflictException } from '@nestjs/common';
import { Types } from 'mongoose';
import type { AuthUser } from '../auth/auth-user.interface';
import { BookingStatus, FlightStatus, Role } from '../common/enums';
import { CabinClass } from '../flights/enums/cabin-class.enum';
import { PassengerType } from './enums/passenger-type.enum';
import { RefundStatus } from './enums/refund-status.enum';
import { FlightChangeService } from './flight-change.service';

describe('FlightChangeService (FLT-27)', () => {
  const userId = new Types.ObjectId();
  const user: AuthUser = {
    id: userId.toHexString(),
    name: 'Traveler',
    email: 'traveler@example.com',
    role: Role.USER,
    mustChangePassword: false,
  };

  const oldFlightId = new Types.ObjectId();
  const newFlightId = new Types.ObjectId();
  const bookingId = new Types.ObjectId();
  const airlineId = new Types.ObjectId();

  const futureDate = (days: number) =>
    new Date(Date.now() + days * 24 * 60 * 60 * 1000);

  function makeBooking(overrides: Record<string, any> = {}) {
    const doc: any = {
      _id: bookingId,
      bookingReference: 'FB-ABC123',
      user: userId,
      status: BookingStatus.CONFIRMED,
      isRoundTrip: false,
      segments: [
        {
          flightId: oldFlightId,
          flightNumber: 'TW 102',
          airlineName: 'TestWings',
          departureAirport: 'CAI',
          arrivalAirport: 'LHR',
          departureTime: futureDate(10),
          arrivalTime: futureDate(10.2),
          cabinClass: CabinClass.ECONOMY,
          seatPrice: 200,
        },
      ],
      passengers: [
        {
          fullName: 'Jane Doe',
          type: PassengerType.ADULT,
          passportNumber: 'P12345',
          extraBags: 0,
          extraBaggageWeightsKg: [],
          extraBaggageFee: 0,
          seatNumber: '4A',
        },
        {
          fullName: 'John Doe',
          type: PassengerType.ADULT,
          passportNumber: 'P67890',
          extraBags: 0,
          extraBaggageWeightsKg: [],
          extraBaggageFee: 0,
          seatNumber: '4B',
        },
      ],
      totalSeats: 2,
      fareTotal: 400,
      baggageTotal: 0,
      totalAmount: 400,
      currency: 'USD',
      expiresAt: futureDate(1),
      paymentId: 'pi_original_123',
      save: jest.fn(),
      ...overrides,
    };
    doc.save.mockImplementation(async () => doc);
    return doc;
  }

  function makeFlight(price: number, availableSeats = 10, overrides: Record<string, any> = {}) {
    return {
      _id: newFlightId,
      airlineId,
      airlineName: 'TestWings',
      flightNumber: 'TW 204',
      departureAirport: 'CAI',
      arrivalAirport: 'LHR',
      departureTimeUtc: futureDate(15),
      arrivalTimeUtc: futureDate(15.2),
      status: FlightStatus.SCHEDULED,
      cabins: [
        {
          cabinClass: CabinClass.ECONOMY,
          totalSeats: 60,
          availableSeats,
          price,
          freeBaggageCount: 1,
          baggageMaxWeightKg: 23,
        },
      ],
      ...overrides,
    };
  }

  function makeService(booking: any, newFlight: any, paymentsService?: any) {
    const flightBookingModel = {
      findById: jest.fn().mockReturnValue({
        exec: jest.fn().mockResolvedValue(booking),
      }),
    };
    const flightModel = {
      find: jest.fn().mockReturnValue({
        sort: jest.fn().mockReturnValue({
          limit: jest.fn().mockReturnValue({
            lean: jest.fn().mockReturnValue({
              exec: jest.fn().mockResolvedValue(newFlight ? [newFlight] : []),
            }),
          }),
        }),
      }),
      findById: jest.fn().mockReturnValue({
        exec: jest.fn().mockResolvedValue(newFlight),
      }),
      findOneAndUpdate: jest.fn().mockReturnValue({
        exec: jest.fn().mockResolvedValue(newFlight),
      }),
      updateOne: jest.fn().mockReturnValue({
        exec: jest.fn().mockResolvedValue({ modifiedCount: 1 }),
      }),
    };
    const airlineModel = {
      findById: jest.fn().mockReturnValue({
        select: jest.fn().mockReturnValue({
          lean: jest.fn().mockReturnValue({
            exec: jest.fn().mockResolvedValue({ isActive: true }),
          }),
        }),
      }),
    };
    const stripeService = {
      createPaymentIntent: jest.fn().mockResolvedValue({
        id: 'pi_diff_999',
        client_secret: 'pi_diff_999_secret',
      }),
      retrievePaymentIntent: jest.fn().mockResolvedValue({
        id: 'pi_diff_999',
        status: 'succeeded',
        amount: 10000,
        metadata: {
          type: 'flight_change',
          bookingId: bookingId.toHexString(),
          newFlightId: newFlightId.toHexString(),
        },
      }),
      createRefund: jest.fn().mockResolvedValue({
        id: 're_diff_555',
        status: 'succeeded',
      }),
    };
    const notificationsService = {
      createForUser: jest.fn().mockResolvedValue(null),
    };

    const service = new FlightChangeService(
      flightBookingModel as any,
      flightModel as any,
      airlineModel as any,
      stripeService as any,
      notificationsService as any,
      paymentsService,
    );

    return {
      service,
      flightBookingModel,
      flightModel,
      stripeService,
      notificationsService,
    };
  }

  it('lists eligible same-route future flights with computed fare difference', async () => {
    const booking = makeBooking();
    const candidate = makeFlight(250, 12);
    const { service } = makeService(booking, candidate);

    const res = await service.getChangeOptions(bookingId.toHexString(), user, {});
    expect(res.options).toHaveLength(1);
    expect(res.options[0]).toMatchObject({
      flightNumber: 'TW 204',
      oldSegmentFare: 400,
      newSegmentFare: 500,
      fareDifference: 100,
    });
  });

  it('rejects changing a non-Confirmed booking', async () => {
    const booking = makeBooking({ status: BookingStatus.PENDING_PAYMENT });
    const { service } = makeService(booking, makeFlight(200));

    await expect(
      service.changeFlight(bookingId.toHexString(), user, {
        newFlightId: newFlightId.toHexString(),
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('creates a Stripe PaymentIntent when fare difference is positive and no paymentIntentId is given', async () => {
    const booking = makeBooking();
    const { service, stripeService, flightModel } = makeService(booking, makeFlight(250));

    const res = await service.changeFlight(bookingId.toHexString(), user, {
      newFlightId: newFlightId.toHexString(),
    });

    expect(res).toEqual({
      paymentRequired: true,
      fareDifference: 100,
      currency: 'USD',
      paymentIntentId: 'pi_diff_999',
      clientSecret: 'pi_diff_999_secret',
    });
    expect(stripeService.createPaymentIntent).toHaveBeenCalledWith(
      expect.objectContaining({
        amountMajorUnits: 100,
        currency: 'USD',
      }),
    );
    expect(flightModel.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it('completes positive fare-difference change once PaymentIntent succeeds, swaps seats, and clears old seat numbers', async () => {
    const booking = makeBooking();
    const { service, flightModel, stripeService, notificationsService } = makeService(
      booking,
      makeFlight(250),
    );

    const res = await service.changeFlight(bookingId.toHexString(), user, {
      newFlightId: newFlightId.toHexString(),
      paymentIntentId: 'pi_diff_999',
    });

    expect(res.paymentRequired).toBe(false);
    expect(res.fareDifference).toBe(100);
    expect(res.booking?.totalAmount).toBe(500);
    expect(res.booking?.segments[0].flightNumber).toBe('TW 204');
    expect(res.booking?.passengers.every((p) => p.seatNumber === undefined)).toBe(true);
    expect(stripeService.retrievePaymentIntent).toHaveBeenCalledWith('pi_diff_999');
    expect(flightModel.findOneAndUpdate).toHaveBeenCalledTimes(1);
    expect(flightModel.updateOne).toHaveBeenCalledTimes(1);
    expect(notificationsService.createForUser).toHaveBeenCalledTimes(1);
  });

  it('rejects a mismatched or unpaid PaymentIntent for positive fare difference', async () => {
    const booking = makeBooking();
    const { service, stripeService } = makeService(booking, makeFlight(250));
    stripeService.retrievePaymentIntent.mockResolvedValue({
      id: 'pi_diff_999',
      status: 'requires_payment_method',
      amount: 10000,
      metadata: {
        type: 'flight_change',
        bookingId: bookingId.toHexString(),
        newFlightId: newFlightId.toHexString(),
      },
    });

    await expect(
      service.changeFlight(bookingId.toHexString(), user, {
        newFlightId: newFlightId.toHexString(),
        paymentIntentId: 'pi_diff_999',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('issues a Stripe partial refund when switching to a cheaper flight', async () => {
    const booking = makeBooking();
    const { service, stripeService } = makeService(booking, makeFlight(150));

    const res = await service.changeFlight(bookingId.toHexString(), user, {
      newFlightId: newFlightId.toHexString(),
    });

    expect(res.paymentRequired).toBe(false);
    expect(res.fareDifference).toBe(-100);
    expect(res.refundAmount).toBe(100);
    expect(res.refundId).toBe('re_diff_555');
    expect(res.refundStatus).toBe(RefundStatus.REFUNDED);
    expect(res.booking?.totalAmount).toBe(300);
    expect(stripeService.createRefund).toHaveBeenCalledWith({
      paymentIntentId: 'pi_original_123',
      amountMajorUnits: 100,
    });
  });

  it('throws ConflictException and does not release old seats if new flight seats run out concurrently', async () => {
    const booking = makeBooking();
    const { service, flightModel } = makeService(booking, makeFlight(200));
    flightModel.findOneAndUpdate.mockReturnValue({
      exec: jest.fn().mockResolvedValue(null),
    });

    await expect(
      service.changeFlight(bookingId.toHexString(), user, {
        newFlightId: newFlightId.toHexString(),
      }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(flightModel.updateOne).not.toHaveBeenCalled();
  });

  function makePaymentsService() {
    return {
      isPaymentIntentRecorded: jest.fn().mockResolvedValue(false),
      recordFlightChangePayment: jest.fn().mockResolvedValue({}),
      issueFlightChangeRefund: jest.fn().mockResolvedValue({
        status: RefundStatus.REFUNDED,
        refunds: [{ _id: new Types.ObjectId() }],
      }),
    };
  }

  it('records the fare-difference payment so later cancellation refunds can use it', async () => {
    const booking = makeBooking();
    const payments = makePaymentsService();
    const { service, notificationsService } = makeService(
      booking,
      makeFlight(250),
      payments,
    );

    await service.changeFlight(bookingId.toHexString(), user, {
      newFlightId: newFlightId.toHexString(),
      paymentIntentId: 'pi_diff_999',
    });

    expect(payments.recordFlightChangePayment).toHaveBeenCalledWith({
      bookingId: bookingId.toHexString(),
      userId: userId.toHexString(),
      paymentIntentId: 'pi_diff_999',
      amount: 100,
      currency: 'USD',
    });
    expect(notificationsService.createForUser).toHaveBeenCalledWith(
      expect.objectContaining({
        message: expect.stringContaining('Fare difference paid: $100.00.'),
      }),
    );
  });

  it('rejects a fare-difference payment that was already used', async () => {
    const booking = makeBooking();
    const payments = makePaymentsService();
    payments.isPaymentIntentRecorded.mockResolvedValue(true);
    const { service, flightModel } = makeService(booking, makeFlight(250), payments);

    await expect(
      service.changeFlight(bookingId.toHexString(), user, {
        newFlightId: newFlightId.toHexString(),
        paymentIntentId: 'pi_diff_999',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(flightModel.findOneAndUpdate).not.toHaveBeenCalled();
    expect(payments.recordFlightChangePayment).not.toHaveBeenCalled();
  });

  it('refunds the fare-difference payment when the new flight sold out after paying', async () => {
    const booking = makeBooking();
    const payments = makePaymentsService();
    const { service, flightModel, stripeService } = makeService(
      booking,
      makeFlight(250),
      payments,
    );
    flightModel.findOneAndUpdate.mockReturnValue({
      exec: jest.fn().mockResolvedValue(null),
    });

    await expect(
      service.changeFlight(bookingId.toHexString(), user, {
        newFlightId: newFlightId.toHexString(),
        paymentIntentId: 'pi_diff_999',
      }),
    ).rejects.toThrow('Your fare difference payment has been refunded.');
    expect(stripeService.createRefund).toHaveBeenCalledWith({
      paymentIntentId: 'pi_diff_999',
      amountMajorUnits: 100,
    });
    expect(payments.recordFlightChangePayment).not.toHaveBeenCalled();
  });

  it('refunds a cheaper fare through PaymentsService so the refund is recorded (PAY-03)', async () => {
    const booking = makeBooking();
    const payments = makePaymentsService();
    const { service, stripeService, notificationsService } = makeService(
      booking,
      makeFlight(150),
      payments,
    );

    const res = await service.changeFlight(bookingId.toHexString(), user, {
      newFlightId: newFlightId.toHexString(),
    });

    expect(payments.issueFlightChangeRefund).toHaveBeenCalledWith({
      bookingId: bookingId.toHexString(),
      userId: userId.toHexString(),
      amount: 100,
      bookingReference: 'FB-ABC123',
    });
    expect(stripeService.createRefund).not.toHaveBeenCalled();
    expect(res.refundAmount).toBe(100);
    expect(res.refundStatus).toBe(RefundStatus.REFUNDED);
    expect(res.booking?.totalAmount).toBe(300);
    expect(notificationsService.createForUser).toHaveBeenCalledWith(
      expect.objectContaining({
        message: expect.stringContaining('Refund initiated: $100.00.'),
      }),
    );
  });
});
