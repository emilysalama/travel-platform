import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Test, TestingModule } from '@nestjs/testing';
import { Types } from 'mongoose';
import type { AuthUser } from '../auth/auth-user.interface';
import { FlightStatus, ProviderType, Role } from '../common/enums';
import { Airline } from '../airlines/schemas/airline.schema';
import { Airport } from '../reference/schemas/airport.schema';
import { Flight } from './schemas/flight.schema';
import { FlightsService } from './flights.service';

type MockQuery<T> = { exec: jest.Mock<Promise<T>, []> };

type TestFlight = {
  _id: Types.ObjectId;
  airlineId: Types.ObjectId;
  status: FlightStatus;
  departureTimeUtc: Date;
};

type UpdatedFlight = TestFlight & {
  toObject: () => Record<string, unknown>;
};

type FlightUpdateFilter = {
  _id: Types.ObjectId;
  airlineId: Types.ObjectId;
  status: FlightStatus;
  departureTimeUtc: { $gt: Date };
};

type FlightUpdate = { $set: Record<string, unknown> };

type FlightUpdateOptions = { new: boolean; runValidators: boolean };

type FlightModelMock = {
  findById: jest.Mock<MockQuery<TestFlight | null>, [string]>;
  findOneAndUpdate: jest.Mock<
    MockQuery<UpdatedFlight | null>,
    [FlightUpdateFilter, FlightUpdate, FlightUpdateOptions]
  >;
};

const query = <T>(value: T): MockQuery<T> => ({
  exec: jest.fn<Promise<T>, []>().mockResolvedValue(value),
});

describe('FlightsService cancellation policy (FLT-09)', () => {
  let service: FlightsService;
  let flightModel: FlightModelMock;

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

  let flight: TestFlight;

  beforeEach(async () => {
    flight = {
      _id: flightId,
      airlineId,
      status: FlightStatus.SCHEDULED,
      departureTimeUtc: new Date(Date.now() + 86400000),
    };
    flightModel = {
      findById: jest.fn((id: string) => {
        void id;
        return query<TestFlight | null>(flight);
      }),
      findOneAndUpdate: jest.fn(
        (
          _filter: FlightUpdateFilter,
          update: FlightUpdate,
        ): MockQuery<UpdatedFlight> => {
          const saved: Record<string, unknown> = {
            ...flight,
            ...update.$set,
          };
          return query({
            ...flight,
            ...update.$set,
            _id: flight._id,
            airlineId: flight.airlineId,
            status: flight.status,
            departureTimeUtc: flight.departureTimeUtc,
            toObject: () => saved,
          });
        },
      ),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        FlightsService,
        { provide: getModelToken(Airline.name), useValue: {} },
        { provide: getModelToken(Airport.name), useValue: {} },
        { provide: getModelToken(Flight.name), useValue: flightModel },
      ],
    }).compile();
    service = module.get(FlightsService);
  });

  it('stores cancellation tiers under the required field names and ownership filter', async () => {
    const cancellationPolicy = [
      { daysBeforeDeparture: 14, refundPercentage: 100 },
      { daysBeforeDeparture: 3, refundPercentage: 25 },
    ];

    await service.setFlightCancellationPolicy(
      flightId.toString(),
      { cancellationPolicy },
      user,
    );

    const [filter, update, options] =
      flightModel.findOneAndUpdate.mock.calls[0];
    expect(filter).toMatchObject({
      _id: flightId,
      airlineId,
      status: FlightStatus.SCHEDULED,
    });
    expect(filter.departureTimeUtc.$gt).toBeInstanceOf(Date);
    expect(update.$set.cancellationPolicy).toEqual(cancellationPolicy);
    expect(options).toMatchObject({ new: true, runValidators: true });
  });

  it('rejects a moderator from another airline', async () => {
    flight.airlineId = new Types.ObjectId();

    await expect(
      service.setFlightCancellationPolicy(
        flightId.toString(),
        {
          cancellationPolicy: [
            { daysBeforeDeparture: 2, refundPercentage: 50 },
          ],
        },
        user,
      ),
    ).rejects.toThrow(ForbiddenException);
    expect(flightModel.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it.each([FlightStatus.DEPARTED, FlightStatus.CANCELLED])(
    'rejects policy updates for %s flights',
    async (status) => {
      flight.status = status;

      await expect(
        service.setFlightCancellationPolicy(
          flightId.toString(),
          { cancellationPolicy: [] },
          user,
        ),
      ).rejects.toThrow(BadRequestException);
      expect(flightModel.findOneAndUpdate).not.toHaveBeenCalled();
    },
  );

  it('rejects Scheduled flights whose departure time is at or before now', async () => {
    flight.departureTimeUtc = new Date(Date.now());

    await expect(
      service.setFlightCancellationPolicy(
        flightId.toString(),
        { cancellationPolicy: [] },
        user,
      ),
    ).rejects.toThrow(BadRequestException);
    expect(flightModel.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it('rechecks departure time immediately before the atomic policy update', async () => {
    const start = new Date('2026-11-17T10:00:00.000Z');
    jest.useFakeTimers().setSystemTime(start);
    flight.departureTimeUtc = new Date(start.getTime() + 1000);
    flightModel.findById.mockReturnValue({
      exec: jest.fn<Promise<TestFlight | null>, []>().mockImplementation(() => {
        jest.setSystemTime(new Date(start.getTime() + 1000));
        return Promise.resolve(flight);
      }),
    });
    flightModel.findOneAndUpdate.mockImplementation((filter) => {
      expect(filter.departureTimeUtc.$gt.getTime()).toBe(
        flight.departureTimeUtc.getTime(),
      );
      return query(null);
    });

    try {
      await expect(
        service.setFlightCancellationPolicy(
          flightId.toString(),
          { cancellationPolicy: [] },
          user,
        ),
      ).rejects.toThrow(BadRequestException);
    } finally {
      jest.useRealTimers();
    }
  });

  it('rejects duplicate cancellation thresholds before writing', async () => {
    await expect(
      service.setFlightCancellationPolicy(
        flightId.toString(),
        {
          cancellationPolicy: [
            { daysBeforeDeparture: 2, refundPercentage: 25 },
            { daysBeforeDeparture: 2, refundPercentage: 50 },
          ],
        },
        user,
      ),
    ).rejects.toThrow(BadRequestException);
    expect(flightModel.findOneAndUpdate).not.toHaveBeenCalled();
  });
});
