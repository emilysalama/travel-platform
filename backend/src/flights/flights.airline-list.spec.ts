import { ForbiddenException } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Test, TestingModule } from '@nestjs/testing';
import { Types } from 'mongoose';
import { Airline } from '../airlines/schemas/airline.schema';
import { Airport } from '../reference/schemas/airport.schema';
import { FlightStatus, ProviderType, Role } from '../common/enums';
import type { AuthUser } from '../auth/auth-user.interface';
import { Flight } from './schemas/flight.schema';
import { FlightsService } from './flights.service';

describe('FlightsService.listAirlineFlights (FLT-03, FLT-30)', () => {
  let service: FlightsService;
  let flightModel: { find: jest.Mock; countDocuments: jest.Mock };
  let airportModel: { find: jest.Mock };
  let chain: Record<
    'select' | 'sort' | 'skip' | 'limit' | 'lean',
    jest.Mock
  > & { exec: jest.Mock };

  const airlineId = new Types.ObjectId();
  const moderator: AuthUser = {
    id: 'user-1',
    name: 'Airline Moderator',
    email: 'moderator@example.test',
    role: Role.AIRLINE_MODERATOR,
    providerType: ProviderType.AIRLINE,
    providerId: airlineId.toString(),
    mustChangePassword: false,
  };
  const flightId = new Types.ObjectId();
  const storedFlight = {
    _id: flightId,
    flightNumber: 'MS 777',
    departureAirport: 'CAI',
    arrivalAirport: 'LHR',
    departureTimeUtc: new Date('2026-12-01T10:00:00.000Z'),
    arrivalTimeUtc: new Date('2026-12-01T15:30:00.000Z'),
    status: FlightStatus.SCHEDULED,
    cabins: [
      {
        cabinClass: 'Economy',
        price: 450,
        totalSeats: 120,
        availableSeats: 45,
        freeBaggageCount: 1,
        baggageMaxWeightKg: 23,
      },
    ],
  };

  /** The filter passed to the first flightModel.find() call. */
  const firstFilter = () =>
    (
      flightModel.find.mock.calls as [{ airlineId: unknown; status: string }][]
    )[0][0];

  beforeEach(async () => {
    chain = {
      select: jest.fn(),
      sort: jest.fn(),
      skip: jest.fn(),
      limit: jest.fn(),
      lean: jest.fn(),
      exec: jest.fn().mockResolvedValue([storedFlight]),
    };
    for (const step of ['select', 'sort', 'skip', 'limit', 'lean'] as const) {
      chain[step].mockReturnValue(chain);
    }
    flightModel = {
      find: jest.fn().mockReturnValue(chain),
      countDocuments: jest
        .fn()
        .mockReturnValue({ exec: jest.fn().mockResolvedValue(11) }),
    };
    airportModel = {
      find: jest.fn().mockReturnValue({
        select: () => ({
          lean: () => ({
            exec: jest.fn().mockResolvedValue([
              {
                iataCode: 'CAI',
                name: 'Cairo International Airport',
                timeZone: 'Africa/Cairo',
              },
              {
                iataCode: 'LHR',
                name: 'London Heathrow Airport',
                timeZone: 'Europe/London',
              },
            ]),
          }),
        }),
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        FlightsService,
        { provide: getModelToken(Airline.name), useValue: {} },
        { provide: getModelToken(Airport.name), useValue: airportModel },
        { provide: getModelToken(Flight.name), useValue: flightModel },
      ],
    }).compile();
    service = module.get(FlightsService);
  });

  it('lists only the moderator’s own Scheduled flights by default, soonest first', async () => {
    await service.listAirlineFlights(moderator, {
      page: 1,
      status: undefined as never,
    });

    const filter = firstFilter();
    expect(String(filter.airlineId)).toBe(airlineId.toString());
    expect(filter.status).toBe(FlightStatus.SCHEDULED);
    expect(flightModel.countDocuments).toHaveBeenCalledWith(filter);
    expect(chain.sort).toHaveBeenCalledWith({ departureTimeUtc: 1, _id: 1 });
  });

  it.each([FlightStatus.DEPARTED, FlightStatus.CANCELLED])(
    'lists %s flights newest first',
    async (status) => {
      await service.listAirlineFlights(moderator, { page: 1, status });

      expect(firstFilter().status).toBe(status);
      expect(chain.sort).toHaveBeenCalledWith({ departureTimeUtc: -1, _id: 1 });
    },
  );

  it('pages 10 at a time and returns page metadata', async () => {
    const result = await service.listAirlineFlights(moderator, {
      page: 2,
      status: FlightStatus.SCHEDULED,
    });

    expect(chain.skip).toHaveBeenCalledWith(10);
    expect(chain.limit).toHaveBeenCalledWith(10);
    expect(result.meta).toEqual({
      page: 2,
      limit: 10,
      total: 11,
      totalPages: 2,
    });
  });

  it('returns local times in each airport’s time zone, like the flight details (GEN-06)', async () => {
    const result = await service.listAirlineFlights(moderator, {
      page: 1,
      status: FlightStatus.SCHEDULED,
    });

    expect(airportModel.find).toHaveBeenCalledWith({
      iataCode: { $in: ['CAI', 'LHR'] },
    });
    expect(result.data).toEqual([
      {
        id: flightId.toString(),
        flightNumber: 'MS 777',
        departureAirport: 'CAI',
        departureAirportName: 'Cairo International Airport',
        arrivalAirport: 'LHR',
        arrivalAirportName: 'London Heathrow Airport',
        departureTimeUtc: storedFlight.departureTimeUtc,
        departureTimeLocal: '2026-12-01 12:00',
        arrivalTimeUtc: storedFlight.arrivalTimeUtc,
        arrivalTimeLocal: '2026-12-01 15:30',
        duration: '5h 30m',
        status: FlightStatus.SCHEDULED,
        cabins: [
          { cabinClass: 'Economy', totalSeats: 120, availableSeats: 45 },
        ],
      },
    ]);
  });

  it('rejects a moderator who is not assigned to an airline', async () => {
    await expect(
      service.listAirlineFlights(
        { ...moderator, providerId: undefined },
        { page: 1, status: FlightStatus.SCHEDULED },
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(flightModel.find).not.toHaveBeenCalled();
  });

  it('rejects a hotel moderator', async () => {
    await expect(
      service.listAirlineFlights(
        {
          ...moderator,
          role: Role.HOTEL_MODERATOR,
          providerType: ProviderType.HOTEL,
        },
        { page: 1, status: FlightStatus.SCHEDULED },
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
});
