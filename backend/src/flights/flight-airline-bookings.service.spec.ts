import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Test, TestingModule } from '@nestjs/testing';
import { Types } from 'mongoose';
import type { AuthUser } from '../auth/auth-user.interface';
import { BookingStatus, ProviderType, Role } from '../common/enums';
import { FlightBooking } from '../flight-bookings/schemas/flight-booking.schema';
import { FlightAirlineBookingsService } from './flight-airline-bookings.service';
import { Flight } from './schemas/flight.schema';

const query = <T>(value: T) => ({ exec: jest.fn().mockResolvedValue(value) });

describe('FlightAirlineBookingsService (FLT-29)', () => {
  const airlineId = new Types.ObjectId();
  const flightId = new Types.ObjectId();
  const user: AuthUser = {
    id: 'moderator-1',
    name: 'Airline Moderator',
    email: 'moderator@example.test',
    role: Role.AIRLINE_MODERATOR,
    providerType: ProviderType.AIRLINE,
    providerId: airlineId.toString(),
    mustChangePassword: false,
  };
  const flight = {
    _id: flightId,
    airlineId,
    cabins: [
      { cabinClass: 'Economy', availableSeats: 42 },
      { cabinClass: 'Business', availableSeats: 3 },
    ],
  };
  let flightModel: { findById: jest.Mock };
  let bookingModel: { find: jest.Mock; countDocuments: jest.Mock };
  let service: FlightAirlineBookingsService;

  beforeEach(async () => {
    flightModel = { findById: jest.fn(() => query(flight)) };
    bookingModel = {
      find: jest.fn(() => ({
        select: jest.fn().mockReturnThis(),
        sort: jest.fn().mockReturnThis(),
        skip: jest.fn().mockReturnThis(),
        limit: jest.fn().mockReturnThis(),
        lean: jest.fn().mockReturnThis(),
        exec: jest.fn().mockResolvedValue([
          {
            bookingReference: 'FB-ABC123',
            status: BookingStatus.CONFIRMED,
            segments: [{ flightId, cabinClass: 'Economy', seatCount: 2 }],
            passengers: [
              { fullName: 'Jane, "Jet"', seatNumber: '3A' },
              { fullName: '=SUM(1,1)', seatNumber: '3B' },
              { fullName: 'Jane\nDoe', seatNumber: '3C' },
            ],
          },
        ]),
      })),
      countDocuments: jest.fn(() => query(1)),
    };
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        FlightAirlineBookingsService,
        { provide: getModelToken(Flight.name), useValue: flightModel },
        { provide: getModelToken(FlightBooking.name), useValue: bookingModel },
      ],
    }).compile();
    service = module.get(FlightAirlineBookingsService);
  });

  it('lists only confirmed/cancelled bookings for the owned flight with remaining seats', async () => {
    await expect(
      service.listFlightBookings(flightId.toString(), 1, user),
    ).resolves.toMatchObject({
      data: [
        {
          bookingReference: 'FB-ABC123',
          cabinClass: 'Economy',
          seats: 2,
          status: BookingStatus.CONFIRMED,
        },
      ],
      remainingSeats: [
        { cabinClass: 'Economy', seatsRemaining: 42 },
        { cabinClass: 'Business', seatsRemaining: 3 },
      ],
      meta: { page: 1, total: 1 },
    });
    expect(bookingModel.find).toHaveBeenCalledWith({
      'segments.flightId': flightId,
      status: {
        $in: [BookingStatus.CONFIRMED, BookingStatus.COMPLETED, BookingStatus.CANCELLED],
      },
    });
  });

  it('denies a moderator assigned to another airline before querying bookings', async () => {
    await expect(
      service.listFlightBookings(flightId.toString(), 1, {
        ...user,
        providerId: new Types.ObjectId().toString(),
      }),
    ).rejects.toThrow(ForbiddenException);
    expect(bookingModel.find).not.toHaveBeenCalled();
  });

  it('rejects invalid IDs and pages', async () => {
    await expect(
      service.listFlightBookings('invalid', 1, user),
    ).rejects.toThrow(BadRequestException);
    await expect(
      service.listFlightBookings(flightId.toString(), 0, user),
    ).rejects.toThrow(BadRequestException);
    expect(bookingModel.find).not.toHaveBeenCalled();
  });

  it('escapes CSV values and neutralizes spreadsheet formulas', async () => {
    const csv = await service.exportFlightBookings(flightId.toString(), user);

    expect(csv).toContain(
      '"bookingReference","passengerName","cabinClass","seatNumber","status"',
    );
    expect(csv).toContain('"Jane, ""Jet"""');
    expect(csv).toContain('"\'=SUM(1,1)"');
    expect(csv).toContain('"Jane\nDoe"');
  });
});
