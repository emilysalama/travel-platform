import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { Types } from 'mongoose';
import { CabinClass } from './enums/cabin-class.enum';
import type { AuthUser } from '../auth/auth-user.interface';
import { FlightStatus, ProviderType, Role } from '../common/enums';
import { Flight } from './schemas/flight.schema';
import { Airport } from '../reference/schemas/airport.schema';
import { FlightBooking } from '../flight-bookings/schemas/flight-booking.schema';
import { NotificationsService } from '../notifications/notifications.service';
import { FlightScheduleService } from './flight-schedule.service';

type FlightStub = {
  _id: Types.ObjectId;
  airlineId: Types.ObjectId;
  flightNumber: string;
  status: FlightStatus;
  departureAirport: string;
  arrivalAirport: string;
  departureTimeUtc: Date;
  arrivalTimeUtc: Date;
  cabins: Array<{
    cabinClass: CabinClass;
    price: number;
    totalSeats: number;
    availableSeats: number;
    freeBaggageCount: number;
    baggageMaxWeightKg: number;
  }>;
  toObject: () => FlightStub;
};

type ExecQuery<T> = { exec: jest.Mock<Promise<T>, []> };
type LeanQuery<T> = ExecQuery<T> & { lean: jest.Mock<LeanQuery<T>, []> };
type SelectLeanQuery<T> = LeanQuery<T> & {
  select: jest.Mock<SelectLeanQuery<T>, [string]>;
};
type ScheduleNotification = {
  recipientId: Types.ObjectId;
  type: string;
  title: string;
  message: string;
  data: Record<string, unknown>;
};
type FlightModelMock = {
  findById: jest.Mock<ExecQuery<FlightStub | null>, [string]>;
  findOneAndUpdate: jest.Mock<
    ExecQuery<FlightStub | null>,
    [Record<string, unknown>, { $set: Record<string, unknown> }, object]
  >;
};

const execQuery = <T>(value: T): ExecQuery<T> => ({
  exec: jest.fn<Promise<T>, []>().mockResolvedValue(value),
});

const leanQuery = <T>(value: T): LeanQuery<T> => {
  const query: LeanQuery<T> = {
    lean: jest.fn<LeanQuery<T>, []>(),
    exec: jest.fn<Promise<T>, []>().mockResolvedValue(value),
  };
  query.lean.mockReturnValue(query);
  return query;
};

const selectLeanQuery = <T>(value: T): SelectLeanQuery<T> => {
  const query: SelectLeanQuery<T> = {
    select: jest.fn<SelectLeanQuery<T>, [string]>(),
    lean: jest.fn<LeanQuery<T>, []>(),
    exec: jest.fn<Promise<T>, []>().mockResolvedValue(value),
  };
  query.select.mockReturnValue(query);
  query.lean.mockReturnValue(query);
  return query;
};

describe('FlightScheduleService (FLT-05)', () => {
  const airlineId = new Types.ObjectId();
  const flightId = new Types.ObjectId();
  const moderator: AuthUser = {
    id: 'moderator-1',
    name: 'Airline Moderator',
    email: 'moderator@example.test',
    role: Role.AIRLINE_MODERATOR,
    providerType: ProviderType.AIRLINE,
    providerId: airlineId.toString(),
    mustChangePassword: false,
  };
  let flight: FlightStub;
  let flightModel: FlightModelMock;
  let airportModel: {
    findOne: jest.Mock<
      LeanQuery<{ iataCode: string; timeZone: string } | null>,
      [{ iataCode: string }]
    >;
  };
  let bookingModel: {
    exists: jest.Mock<Promise<boolean>, [Record<string, unknown>]>;
    find: jest.Mock<
      SelectLeanQuery<Array<{ user: Types.ObjectId }>>,
      [Record<string, unknown>]
    >;
  };
  let notificationsService: {
    createForUser: jest.Mock<Promise<unknown>, [ScheduleNotification]>;
  };
  let service: FlightScheduleService;

  beforeEach(async () => {
    flight = {
      _id: flightId,
      airlineId,
      flightNumber: 'MS123',
      status: FlightStatus.SCHEDULED,
      departureAirport: 'CAI',
      arrivalAirport: 'LHR',
      departureTimeUtc: new Date('2028-12-01T08:00:00.000Z'),
      arrivalTimeUtc: new Date('2028-12-01T12:00:00.000Z'),
      cabins: [
        {
          cabinClass: CabinClass.ECONOMY,
          price: 100,
          totalSeats: 10,
          availableSeats: 8,
          freeBaggageCount: 1,
          baggageMaxWeightKg: 23,
        },
      ],
      toObject: jest.fn(() => ({ ...flight })),
    };
    flightModel = {
      findById: jest.fn<ExecQuery<FlightStub | null>, [string]>(() =>
        execQuery(flight),
      ),
      findOneAndUpdate: jest.fn<
        ExecQuery<FlightStub | null>,
        [Record<string, unknown>, { $set: Record<string, unknown> }, object]
      >((_filter, update) =>
        execQuery({
          ...flight,
          ...update.$set,
          toObject: () => ({ ...flight, ...update.$set }),
        }),
      ),
    };
    airportModel = {
      findOne: jest.fn<
        LeanQuery<{ iataCode: string; timeZone: string } | null>,
        [{ iataCode: string }]
      >(({ iataCode }) =>
        leanQuery(
          iataCode === 'CAI'
            ? { iataCode, timeZone: 'Africa/Cairo' }
            : { iataCode, timeZone: 'Europe/London' },
        ),
      ),
    };
    bookingModel = {
      exists: jest
        .fn<Promise<boolean>, [Record<string, unknown>]>()
        .mockResolvedValue(false),
      find: jest.fn<
        SelectLeanQuery<Array<{ user: Types.ObjectId }>>,
        [Record<string, unknown>]
      >(() => selectLeanQuery([{ user: new Types.ObjectId() }])),
    };
    notificationsService = {
      createForUser: jest
        .fn<Promise<unknown>, [ScheduleNotification]>()
        .mockResolvedValue({}),
    };
    const module = await Test.createTestingModule({
      providers: [
        FlightScheduleService,
        { provide: getModelToken(Flight.name), useValue: flightModel },
        { provide: getModelToken(Airport.name), useValue: airportModel },
        {
          provide: getModelToken(FlightBooking.name),
          useValue: bookingModel,
        },
        { provide: NotificationsService, useValue: notificationsService },
      ],
    }).compile();
    service = module.get(FlightScheduleService);
  });

  it('updates cabin price and capacity while preserving held seats', async () => {
    await service.updateScheduledFlight(
      flightId.toString(),
      {
        cabins: [
          { cabinClass: CabinClass.ECONOMY, price: 125, totalSeats: 12 },
        ],
      },
      moderator,
    );

    const [filter, update, options] =
      flightModel.findOneAndUpdate.mock.calls[0];
    expect(filter).toMatchObject({
      _id: flightId,
      airlineId,
      status: FlightStatus.SCHEDULED,
      cabins: flight.cabins,
    });
    expect(update.$set.cabins[0]).toMatchObject({
      price: 125,
      totalSeats: 12,
      availableSeats: 10,
      baggageMaxWeightKg: 23,
    });
    expect(options).toEqual({ new: true, runValidators: true });
    expect(bookingModel.find).not.toHaveBeenCalled();
  });

  it('permits edits only while the flight status is Scheduled', async () => {
    for (const status of [FlightStatus.CANCELLED, FlightStatus.DEPARTED]) {
      flight.status = status;
      await expect(
        service.updateScheduledFlight(
          flightId.toString(),
          { cabins: [{ cabinClass: CabinClass.ECONOMY, price: 120 }] },
          moderator,
        ),
      ).rejects.toThrow(BadRequestException);
    }
    expect(flightModel.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it('rejects a Scheduled flight whose departure time has passed', async () => {
    flight.departureTimeUtc = new Date(Date.now() - 1);

    await expect(
      service.updateScheduledFlight(
        flightId.toString(),
        { cabins: [{ cabinClass: CabinClass.ECONOMY, price: 120 }] },
        moderator,
      ),
    ).rejects.toThrow('Departed flights cannot be edited');
    expect(flightModel.findOneAndUpdate).not.toHaveBeenCalled();
  });
  it('rejects capacity below occupied or held seats', async () => {
    await expect(
      service.updateScheduledFlight(
        flightId.toString(),
        { cabins: [{ cabinClass: CabinClass.ECONOMY, totalSeats: 1 }] },
        moderator,
      ),
    ).rejects.toThrow(BadRequestException);
    expect(flightModel.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it('denies another airline and prevents airport changes after any booking', async () => {
    await expect(
      service.updateScheduledFlight(
        flightId.toString(),
        { arrivalAirport: 'DXB' },
        {
          ...moderator,
          providerId: new Types.ObjectId().toString(),
        },
      ),
    ).rejects.toThrow(ForbiddenException);
    bookingModel.exists.mockResolvedValue(true);
    await expect(
      service.updateScheduledFlight(
        flightId.toString(),
        { arrivalAirport: 'DXB', arrivalLocalDateTime: '2028-12-01T16:00' },
        moderator,
      ),
    ).rejects.toThrow(BadRequestException);
    expect(flightModel.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it('uses an atomic compare-and-set and notifies confirmed passengers when times change', async () => {
    await service.updateScheduledFlight(
      flightId.toString(),
      { departureLocalDateTime: '2028-12-01T09:00' },
      moderator,
    );
    expect(flightModel.findOneAndUpdate).toHaveBeenCalledTimes(1);
    const notificationCall =
      notificationsService.createForUser.mock.calls[0][0];
    expect(notificationCall.recipientId).toBeInstanceOf(Types.ObjectId);
    expect(notificationCall.type).toBe('flight_schedule_changed');
    expect(notificationCall.data.flightId).toBe(flightId.toString());

    flightModel.findOneAndUpdate.mockReturnValue(
      execQuery<FlightStub | null>(null),
    );
    await expect(
      service.updateScheduledFlight(
        flightId.toString(),
        { cabins: [{ cabinClass: CabinClass.ECONOMY, price: 130 }] },
        moderator,
      ),
    ).rejects.toThrow(ConflictException);
  });
});
