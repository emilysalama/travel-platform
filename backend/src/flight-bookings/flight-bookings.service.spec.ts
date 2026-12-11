import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getModelToken } from '@nestjs/mongoose';
import { FlightBookingsService } from './flight-bookings.service';
import { FlightBooking } from './schemas/flight-booking.schema';
import { Flight } from '../flights/schemas/flight.schema';
import { PaymentsService } from '../payments/payments.service';
import { PaymentBookingType } from '../payments/enums/payment.enums';
import { BookingStatus, FlightStatus, Role } from '../common/enums';
import { CabinClass } from '../flights/enums/cabin-class.enum';
import { PassengerType } from './enums/passenger-type.enum';
import type { AuthUser } from '../auth/auth-user.interface';

describe('FlightBookingsService', () => {
  let service: FlightBookingsService;
  let mockModel: any;
  let mockFlightModel: any;
  let mockPaymentsService: any;

  const mockUser: AuthUser = {
    id: '672fd3456789abcd12345678',
    name: 'Ziad Islam',
    email: 'ziad@example.com',
    role: Role.USER,
    mustChangePassword: false,
  };

  const otherUser: AuthUser = {
    id: '672fd3456789abcd87654321',
    name: 'Other User',
    email: 'other@example.com',
    role: Role.USER,
    mustChangePassword: false,
  };

  const adminUser: AuthUser = {
    id: '672fd3456789abcd99999999',
    name: 'Admin User',
    email: 'admin@example.com',
    role: Role.ADMIN,
    mustChangePassword: false,
  };

  const sampleFlight = {
    _id: '672fd3456789abcd12345678',
    flightNumber: 'MS 777',
    airlineName: 'EgyptAir',
    departureAirport: 'CAI',
    arrivalAirport: 'LHR',
    departureTimeUtc: new Date(Date.now() + 86400000 * 10),
    arrivalTimeUtc: new Date(Date.now() + 86400000 * 10 + 3600000 * 5),
    status: FlightStatus.SCHEDULED,
    cabins: [
      {
        cabinClass: CabinClass.ECONOMY,
        price: 400,
        totalSeats: 100,
        availableSeats: 50,
        baggageMaxWeightKg: 23,
      },
    ],
    extraBagPrice: 50,
    maxExtraBagsPerPassenger: 2,
    cancellationPolicy: [
      { daysBeforeDeparture: 7, refundPercentage: 80 },
      { daysBeforeDeparture: 2, refundPercentage: 50 },
    ],
  };

  beforeEach(async () => {
    mockModel = jest.fn().mockImplementation((data) => ({
      ...data,
      _id: '672fd3456789abcd12345678',
      save: jest.fn().mockResolvedValue({
        _id: '672fd3456789abcd12345678',
        ...data,
      }),
    }));

    mockModel.findById = jest.fn();
    mockModel.find = jest.fn();

    mockFlightModel = {
      findById: jest.fn().mockReturnValue({
        exec: jest.fn().mockResolvedValue(sampleFlight),
      }),
      findOneAndUpdate: jest.fn().mockResolvedValue(sampleFlight),
      updateOne: jest.fn().mockResolvedValue({ modifiedCount: 1 }),
    };

    mockPaymentsService = {
      issueRefund: jest.fn().mockResolvedValue({
        refundRequired: true,
        refundPercentage: 80,
        refundAmount: 400,
        refund: { _id: 'refund-123' },
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        FlightBookingsService,
        {
          provide: getModelToken(FlightBooking.name),
          useValue: mockModel,
        },
        {
          provide: getModelToken(Flight.name),
          useValue: mockFlightModel,
        },
        {
          provide: PaymentsService,
          useValue: mockPaymentsService,
        },
      ],
    }).compile();

    service = module.get<FlightBookingsService>(FlightBookingsService);
  });

  describe('holdSeats (FLT-22)', () => {
    it('atomically reserves seats and creates booking with Pending Payment', async () => {
      const result = await service.holdSeats(
        {
          flightId: '672fd3456789abcd12345678',
          cabinClass: CabinClass.ECONOMY,
          passengers: [
            {
              fullName: 'Ziad Islam',
              dateOfBirth: '1995-01-01',
              passportNumber: 'A12345678',
              type: PassengerType.ADULT,
            },
          ],
        },
        mockUser.id,
      );

      expect(mockFlightModel.findOneAndUpdate).toHaveBeenCalled();
      const outboundFilter = mockFlightModel.findOneAndUpdate.mock.calls[0][0];
      expect(outboundFilter.departureTimeUtc.$gt).toBeInstanceOf(Date);
      expect(outboundFilter.departureTimeUtc.$gt.getTime()).toBeLessThan(
        sampleFlight.departureTimeUtc.getTime(),
      );
      expect(result.status).toBe(BookingStatus.PENDING_PAYMENT);
      expect(result.bookingReference).toMatch(/^FB-[A-Z0-9]{6}$/);
      expect(result.expiresAt.getTime()).toBeGreaterThan(Date.now());
    });

    it('does not hold outbound seats if the Scheduled flight has departed', async () => {
      const pastDeparture = new Date(Date.now() - 1000);
      const summarySpy = jest
        .spyOn(service, 'createSummary')
        .mockResolvedValue({ totalSeats: 1 } as any);
      mockFlightModel.findOneAndUpdate.mockResolvedValue(null);
      try {
        await expect(
          service.holdSeats(
            {
              flightId: sampleFlight._id,
              cabinClass: CabinClass.ECONOMY,
              passengers: [
                {
                  fullName: 'Ziad Islam',
                  dateOfBirth: '1995-01-01',
                  passportNumber: 'A12345678',
                  type: PassengerType.ADULT,
                },
              ],
            },
            mockUser.id,
          ),
        ).rejects.toThrow(BadRequestException);
      } finally {
        summarySpy.mockRestore();
      }

      const outboundFilter = mockFlightModel.findOneAndUpdate.mock.calls[0][0];
      expect(outboundFilter.departureTimeUtc.$gt).toBeInstanceOf(Date);
      expect(outboundFilter.departureTimeUtc.$gt.getTime()).toBeGreaterThanOrEqual(
        pastDeparture.getTime(),
      );
    });

    it('does not hold return seats if the Scheduled return flight has departed', async () => {
      const pastReturnDeparture = new Date(Date.now() - 1000);
      const summarySpy = jest
        .spyOn(service, 'createSummary')
        .mockResolvedValue({ totalSeats: 1 } as any);
      mockFlightModel.findOneAndUpdate
        .mockResolvedValueOnce(sampleFlight)
        .mockResolvedValueOnce(null);
      const dto = {
        flightId: sampleFlight._id,
        returnFlightId: '672fd3456789abcd87654321',
        cabinClass: CabinClass.ECONOMY,
        passengers: [
          {
            fullName: 'Ziad Islam',
            dateOfBirth: '1995-01-01',
            passportNumber: 'A12345678',
            type: PassengerType.ADULT,
          },
        ],
      };

      try {
        await expect(service.holdSeats(dto, mockUser.id)).rejects.toThrow(
          BadRequestException,
        );
      } finally {
        summarySpy.mockRestore();
      }

      const outboundFilter = mockFlightModel.findOneAndUpdate.mock.calls[0][0];
      const returnFilter = mockFlightModel.findOneAndUpdate.mock.calls[1][0];
      expect(outboundFilter.departureTimeUtc.$gt).toBeInstanceOf(Date);
      expect(returnFilter.departureTimeUtc.$gt).toEqual(
        outboundFilter.departureTimeUtc.$gt,
      );
      expect(returnFilter.departureTimeUtc.$gt.getTime()).toBeGreaterThanOrEqual(
        pastReturnDeparture.getTime(),
      );
      expect(mockFlightModel.updateOne).toHaveBeenCalled();
    });
  });

  describe('getBookingById ownership (ACC-11, FLT-25)', () => {
    it('allows the booking owner to view details', async () => {
      mockModel.findById.mockReturnValue({
        exec: jest.fn().mockResolvedValue({
          _id: '672fd3456789abcd12345678',
          user: mockUser.id,
          bookingReference: 'FB-ABC123',
          status: BookingStatus.CONFIRMED,
          segments: [],
          passengers: [],
          totalSeats: 1,
          fareTotal: 400,
          baggageTotal: 0,
          totalAmount: 400,
          currency: 'USD',
          expiresAt: new Date(),
        }),
      });

      const booking = await service.getBookingById('672fd3456789abcd12345678', mockUser);
      expect(booking.bookingReference).toBe('FB-ABC123');
    });

    it('allows admin to view booking details', async () => {
      mockModel.findById.mockReturnValue({
        exec: jest.fn().mockResolvedValue({
          _id: '672fd3456789abcd12345678',
          user: mockUser.id,
          bookingReference: 'FB-ABC123',
          status: BookingStatus.CONFIRMED,
          segments: [],
          passengers: [],
          totalSeats: 1,
          fareTotal: 400,
          baggageTotal: 0,
          totalAmount: 400,
          currency: 'USD',
          expiresAt: new Date(),
        }),
      });

      const booking = await service.getBookingById('672fd3456789abcd12345678', adminUser);
      expect(booking.bookingReference).toBe('FB-ABC123');
    });

    it('rejects access from non-owner user (ACC-11)', async () => {
      mockModel.findById.mockReturnValue({
        exec: jest.fn().mockResolvedValue({
          _id: '672fd3456789abcd12345678',
          user: mockUser.id,
        }),
      });

      await expect(
        service.getBookingById('672fd3456789abcd12345678', otherUser),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('cancelBooking (FLT-26)', () => {
    it('blocks cancellation after flight departure', async () => {
      const pastDeparture = new Date(Date.now() - 3600 * 1000);
      mockModel.findById.mockReturnValue({
        exec: jest.fn().mockResolvedValue({
          _id: '672fd3456789abcd12345678',
          user: mockUser.id,
          status: BookingStatus.CONFIRMED,
          segments: [{ departureTime: pastDeparture }],
        }),
      });

      await expect(
        service.cancelBooking('672fd3456789abcd12345678', mockUser, {}),
      ).rejects.toThrow(BadRequestException);
    });

    it('cancels confirmed booking and computes refund according to airline cancellation tiers (FLT-26, FLT-09)', async () => {
      const futureDeparture = new Date(Date.now() + 86400000 * 10); // 10 days ahead -> >= 7 days tier = 80%
      const bookingData: any = {
        _id: '672fd3456789abcd12345678',
        user: mockUser.id,
        status: BookingStatus.CONFIRMED,
        totalAmount: 500,
        currency: 'USD',
        segments: [
          {
            flightId: '672fd3456789abcd12345678',
            cabinClass: CabinClass.ECONOMY,
            seatCount: 1,
            departureTime: futureDeparture,
          },
        ],
        passengers: [],
        save: jest.fn().mockImplementation(function () {
          return Promise.resolve(this);
        }),
      };

      mockModel.findById.mockReturnValue({
        exec: jest.fn().mockResolvedValue(bookingData),
      });

      const cancelled = await service.cancelBooking(
        '672fd3456789abcd12345678',
        mockUser,
        { reason: 'Change of schedule' },
      );

      expect(cancelled.status).toBe(BookingStatus.CANCELLED);
      expect(cancelled.cancellation?.refundPercentage).toBe(80);
      expect(cancelled.cancellation?.refundAmount).toBe(400);
      expect(mockFlightModel.updateOne).toHaveBeenCalled(); // returned seats back to inventory
      expect(mockPaymentsService.issueRefund).toHaveBeenCalledWith({
        bookingType: PaymentBookingType.FLIGHT,
        bookingId: '672fd3456789abcd12345678',
        userId: mockUser.id,
        totalAmount: 500,
        eventDate: futureDeparture,
        tiers: [
          { daysBefore: 7, refundPercentage: 80 },
          { daysBefore: 2, refundPercentage: 50 },
        ],
        isProviderCancellation: false,
      });
    });

    it('catches and logs errors when issueRefund throws without failing cancellation', async () => {
      const futureDeparture = new Date(Date.now() + 10 * 86400000);
      const bookingData: any = {
        _id: '672fd3456789abcd12345678',
        bookingReference: 'FB-TEST01',
        user: mockUser.id,
        status: BookingStatus.CONFIRMED,
        totalAmount: 500,
        currency: 'USD',
        segments: [
          {
            flightId: '672fd3456789abcd12345678',
            cabinClass: CabinClass.ECONOMY,
            seatCount: 1,
            departureTime: futureDeparture,
          },
        ],
        passengers: [],
        save: jest.fn().mockImplementation(function () {
          return Promise.resolve(this);
        }),
      };

      mockModel.findById.mockReturnValue({
        exec: jest.fn().mockResolvedValue(bookingData),
      });

      mockPaymentsService.issueRefund.mockRejectedValueOnce(
        new Error('Stripe API error: Card network unavailable'),
      );
      const loggerSpy = jest
        .spyOn((service as any).logger, 'error')
        .mockImplementation(() => {});

      const cancelled = await service.cancelBooking(
        '672fd3456789abcd12345678',
        mockUser,
        { reason: 'Change of schedule' },
      );

      expect(cancelled.status).toBe(BookingStatus.CANCELLED);
      expect(cancelled.cancellation?.refundPercentage).toBe(80);
      expect(cancelled.cancellation?.refundAmount).toBe(400);
      expect(mockFlightModel.updateOne).toHaveBeenCalled();
      expect(mockPaymentsService.issueRefund).toHaveBeenCalled();
      expect(loggerSpy).toHaveBeenCalled();
      loggerSpy.mockRestore();
    });

    it('does not call issueRefund when refund amount is 0', async () => {
      const departureSoon = new Date(Date.now() + 3600 * 1000); // 1 hour ahead, 0 days -> 0% refund
      const bookingData: any = {
        _id: '672fd3456789abcd12345678',
        user: mockUser.id,
        status: BookingStatus.CONFIRMED,
        totalAmount: 500,
        currency: 'USD',
        segments: [
          {
            flightId: '672fd3456789abcd12345678',
            cabinClass: CabinClass.ECONOMY,
            seatCount: 1,
            departureTime: departureSoon,
          },
        ],
        passengers: [],
        save: jest.fn().mockImplementation(function () {
          return Promise.resolve(this);
        }),
      };
      mockModel.findById.mockReturnValue({
        exec: jest.fn().mockResolvedValue(bookingData),
      });

      const cancelled = await service.cancelBooking(
        '672fd3456789abcd12345678',
        mockUser,
        {},
      );

      expect(cancelled.cancellation?.refundAmount).toBe(0);
      expect(mockPaymentsService.issueRefund).not.toHaveBeenCalled();
    });

    it('applies the daysBeforeDeparture tier at its exact remaining-day boundary', async () => {
      const now = new Date('2026-12-01T12:00:00.000Z');
      jest.useFakeTimers().setSystemTime(now);
      try {
        const bookingData: any = {
          _id: '672fd3456789abcd12345678',
          user: mockUser.id,
          status: BookingStatus.CONFIRMED,
          totalAmount: 500,
          currency: 'USD',
          segments: [
            {
              flightId: '672fd3456789abcd12345678',
              cabinClass: CabinClass.ECONOMY,
              seatCount: 1,
              departureTime: new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000),
            },
          ],
          passengers: [],
          save: jest.fn().mockImplementation(function () {
            return Promise.resolve(this);
          }),
        };
        mockModel.findById.mockReturnValue({
          exec: jest.fn().mockResolvedValue(bookingData),
        });

        const cancelled = await service.cancelBooking(
          '672fd3456789abcd12345678',
          mockUser,
          { reason: 'Change of schedule' },
        );

        expect(cancelled.cancellation?.refundPercentage).toBe(80);
        expect(cancelled.cancellation?.refundAmount).toBe(400);
      } finally {
        jest.useRealTimers();
      }
    });
  });

  describe('extra baggage weight validation (FLT-08, FLT-19)', () => {
    it('accepts valid extra bag count and matching weights within limit', async () => {
      const summary = await service.createSummary({
        flightId: sampleFlight._id,
        cabinClass: CabinClass.ECONOMY,
        passengers: [
          {
            fullName: 'Ziad Islam',
            dateOfBirth: '1995-01-01',
            passportNumber: 'A12345678',
            type: PassengerType.ADULT,
            extraBags: 2,
            extraBaggageWeightsKg: [20, 23],
          },
        ],
      });

      expect(summary.passengers[0].extraBags).toBe(2);
      expect(summary.passengers[0].extraBaggageWeightsKg).toEqual([20, 23]);
      expect(summary.passengers[0].extraBaggageFee).toBe(100);
      expect(summary.baggageTotal).toBe(100);
    });

    it('rejects when extra baggage weight exceeds cabin baggageMaxWeightKg', async () => {
      await expect(
        service.createSummary({
          flightId: sampleFlight._id,
          cabinClass: CabinClass.ECONOMY,
          passengers: [
            {
              fullName: 'Ziad Islam',
              dateOfBirth: '1995-01-01',
              passportNumber: 'A12345678',
              type: PassengerType.ADULT,
              extraBags: 1,
              extraBaggageWeightsKg: [25], // Limit is 23 kg
            },
          ],
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects when extra baggage weights count does not match extraBags count', async () => {
      await expect(
        service.createSummary({
          flightId: sampleFlight._id,
          cabinClass: CabinClass.ECONOMY,
          passengers: [
            {
              fullName: 'Ziad Islam',
              dateOfBirth: '1995-01-01',
              passportNumber: 'A12345678',
              type: PassengerType.ADULT,
              extraBags: 2,
              extraBaggageWeightsKg: [20], // Provided 1 weight for 2 bags
            },
          ],
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects when bag weight is zero or negative', async () => {
      await expect(
        service.createSummary({
          flightId: sampleFlight._id,
          cabinClass: CabinClass.ECONOMY,
          passengers: [
            {
              fullName: 'Ziad Islam',
              dateOfBirth: '1995-01-01',
              passportNumber: 'A12345678',
              type: PassengerType.ADULT,
              extraBags: 1,
              extraBaggageWeightsKg: [0],
            },
          ],
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects when weights are provided but extraBags is zero', async () => {
      await expect(
        service.createSummary({
          flightId: sampleFlight._id,
          cabinClass: CabinClass.ECONOMY,
          passengers: [
            {
              fullName: 'Ziad Islam',
              dateOfBirth: '1995-01-01',
              passportNumber: 'A12345678',
              type: PassengerType.ADULT,
              extraBags: 0,
              extraBaggageWeightsKg: [15],
            },
          ],
        }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('getUserBookings categories (FLT-25)', () => {
    it('includes Expired bookings alongside Cancelled in the cancelled category', async () => {
      mockModel.find = jest.fn().mockReturnValue({
        sort: jest.fn().mockReturnValue({
          exec: jest.fn().mockResolvedValue([]),
        }),
      });

      mockModel.updateMany = jest.fn().mockReturnValue({
        exec: jest.fn().mockResolvedValue({ modifiedCount: 0 }),
      });

      await service.getUserBookings('507f1f77bcf86cd799439011', 'cancelled');

      expect(mockModel.find).toHaveBeenCalledWith(
        expect.objectContaining({
          status: { $in: [BookingStatus.CANCELLED, BookingStatus.EXPIRED] },
        }),
      );
    });

    it('completes the user\'s finished trips first and groups by the outbound departure (GEN-11)', async () => {
      mockModel.find = jest.fn().mockReturnValue({
        sort: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue([]) }),
      });
      mockModel.updateMany = jest.fn().mockReturnValue({
        exec: jest.fn().mockResolvedValue({ modifiedCount: 1 }),
      });

      await service.getUserBookings('507f1f77bcf86cd799439011', 'upcoming');

      const [filter, update] = mockModel.updateMany.mock.calls[0];
      expect(filter).toMatchObject({
        status: BookingStatus.CONFIRMED,
        segments: { $not: { $elemMatch: { arrivalTime: { $gt: expect.any(Date) } } } },
      });
      expect(String(filter.user)).toBe('507f1f77bcf86cd799439011');
      expect(update).toEqual({ $set: { status: BookingStatus.COMPLETED } });
      expect(mockModel.find.mock.calls[0][0]['segments.0.departureTime']).toEqual({
        $gte: expect.any(Date),
      });
    });
  });
});
