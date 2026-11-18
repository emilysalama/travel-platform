import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Test, TestingModule } from '@nestjs/testing';
import { Types } from 'mongoose';
import type { AuthUser } from '../auth/auth-user.interface';
import { ProviderType, Role } from '../common/enums';
import { Airline } from '../airlines/schemas/airline.schema';
import { Airport } from '../reference/schemas/airport.schema';
import { Flight } from './schemas/flight.schema';
import { CabinClass } from './enums/cabin-class.enum';
import { FlightsService } from './flights.service';

type Query<T> = { exec: jest.Mock<Promise<T>, []> };
type TestCabin = {
  cabinClass: CabinClass;
  price: number;
  totalSeats: number;
  availableSeats: number;
  freeBaggageCount: number;
  baggageMaxWeightKg: number;
};
type TestFlight = {
  _id: Types.ObjectId;
  airlineId: Types.ObjectId;
  cabins: TestCabin[];
  toObject: () => Record<string, unknown>;
};
type FlightUpdate = { $set: { cabins: TestCabin[] } };
type FlightModelMock = {
  findById: jest.Mock<Query<TestFlight | null>, [string]>;
  findOneAndUpdate: jest.Mock<
    Query<TestFlight | null>,
    [Record<string, unknown>, FlightUpdate, Record<string, unknown>]
  >;
};

const query = <T>(value: T): Query<T> => ({
  exec: jest.fn<Promise<T>, []>().mockResolvedValue(value),
});

const inputCabin = {
  cabinClass: CabinClass.ECONOMY,
  price: 250,
  totalSeats: 100,
  freeBaggageCount: 1,
  baggageMaxWeightKg: 23,
};

describe('FlightsService cabin inventory (FLT-04)', () => {
  let service: FlightsService;
  let flightModel: FlightModelMock;
  const airlineId = new Types.ObjectId();
  const flightId = new Types.ObjectId();
  const owner: AuthUser = {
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
      cabins: [],
      toObject: () => ({ _id: flightId, airlineId, cabins: flight.cabins }),
    };
    flightModel = {
      findById: jest.fn(() => query(flight)),
      findOneAndUpdate: jest.fn(
        (
          _filter: Record<string, unknown>,
          update: FlightUpdate,
        ): Query<TestFlight | null> => {
          const changed: TestFlight = {
            ...flight,
            cabins: update.$set.cabins,
            toObject: () => ({
              _id: flightId,
              airlineId,
              cabins: update.$set.cabins,
            }),
          };
          flight.cabins = changed.cabins;
          return query(changed);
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

  it('sets up cabin inventory and starts available seats at the configured count', async () => {
    const result = await service.configureFlightCabins(
      flightId.toString(),
      { cabins: [inputCabin] },
      owner,
    );

    expect(result.cabins).toEqual([
      { ...inputCabin, availableSeats: inputCabin.totalSeats },
    ]);
    const [filter, update, options] =
      flightModel.findOneAndUpdate.mock.calls[0];
    expect(filter).toMatchObject({ _id: flightId, airlineId });
    expect(filter.cabins).toEqual({ $eq: [] });
    expect(update.$set).toMatchObject({ cabins: result.cabins });
    expect(options).toMatchObject({ new: true, runValidators: true });
  });

  it('rejects changing an existing cabin price through the FLT-04 endpoint', async () => {
    flight.cabins = [
      {
        cabinClass: CabinClass.ECONOMY,
        price: 200,
        totalSeats: 100,
        availableSeats: 73,
        freeBaggageCount: 1,
        baggageMaxWeightKg: 23,
      },
    ];
    const existingCabins = structuredClone(flight.cabins);

    await expect(
      service.configureFlightCabins(
        flightId.toString(),
        { cabins: [{ ...inputCabin, price: 300 }] },
        owner,
      ),
    ).rejects.toThrow(ConflictException);

    expect(flight.cabins).toEqual(existingCabins);
    expect(flightModel.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it('rejects changing an existing cabin seat count through the FLT-04 endpoint', async () => {
    flight.cabins = [
      {
        cabinClass: CabinClass.ECONOMY,
        price: 200,
        totalSeats: 100,
        availableSeats: 73,
        freeBaggageCount: 1,
        baggageMaxWeightKg: 23,
      },
    ];
    const existingCabins = structuredClone(flight.cabins);

    await expect(
      service.configureFlightCabins(
        flightId.toString(),
        { cabins: [{ ...inputCabin, totalSeats: 110 }] },
        owner,
      ),
    ).rejects.toThrow(ConflictException);
    expect(flight.cabins).toEqual(existingCabins);
    expect(flightModel.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it('rejects cabin reconfiguration without altering occupied inventory', async () => {
    flight.cabins = [
      {
        cabinClass: CabinClass.ECONOMY,
        price: 200,
        totalSeats: 100,
        availableSeats: 73,
        freeBaggageCount: 1,
        baggageMaxWeightKg: 23,
      },
    ];
    const existingCabins = structuredClone(flight.cabins);

    await expect(
      service.configureFlightCabins(
        flightId.toString(),
        {
          cabins: [
            { ...inputCabin, freeBaggageCount: 2, baggageMaxWeightKg: 30 },
          ],
        },
        owner,
      ),
    ).rejects.toThrow(ConflictException);
    expect(flight.cabins).toEqual(existingCabins);
    expect(flightModel.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it('rejects a moderator who does not own the flight', async () => {
    const otherAirlineId = new Types.ObjectId();
    flight.airlineId = otherAirlineId;

    await expect(
      service.configureFlightCabins(
        flightId.toString(),
        { cabins: [inputCabin] },
        owner,
      ),
    ).rejects.toThrow(ForbiddenException);
    expect(flightModel.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it('rejects invalid flight IDs and detects a concurrent inventory update', async () => {
    await expect(
      service.configureFlightCabins('invalid', { cabins: [inputCabin] }, owner),
    ).rejects.toThrow(BadRequestException);

    flightModel.findOneAndUpdate.mockReturnValue(query(null));
    await expect(
      service.configureFlightCabins(
        flightId.toString(),
        { cabins: [inputCabin] },
        owner,
      ),
    ).rejects.toThrow(ConflictException);
  });
});
