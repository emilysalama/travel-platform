import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Test, TestingModule } from '@nestjs/testing';
import { Types } from 'mongoose';
import type { AuthUser } from '../auth/auth-user.interface';
import { ProviderType, Role } from '../common/enums';
import { Airline } from '../airlines/schemas/airline.schema';
import { Airport } from '../reference/schemas/airport.schema';
import { Flight } from './schemas/flight.schema';
import { FlightsService } from './flights.service';

type Query<T> = { exec: jest.Mock<Promise<T>, []> };

const query = <T>(value: T): Query<T> => ({
  exec: jest.fn<Promise<T>, []>().mockResolvedValue(value),
});

type TestFlight = {
  _id: Types.ObjectId;
  airlineId: Types.ObjectId;
  cabins: Array<{
    cabinClass: string;
    baggageMaxWeightKg: number;
    freeBaggageCount: number;
  }>;
  extraBagPrice?: number;
  maxExtraBagsPerPassenger?: number;
  toObject?: () => Record<string, unknown>;
};

type PolicyUpdate = {
  $set: {
    extraBagPrice: number;
    maxExtraBagsPerPassenger: number;
  };
};

type PolicyUpdateOptions = { new: boolean; runValidators: boolean };

describe('FlightsService baggage policy (FLT-08)', () => {
  let service: FlightsService;
  let flightModel: {
    findById: jest.Mock<Query<TestFlight | null>, [string]>;
    findOneAndUpdate: jest.Mock<
      Query<TestFlight | null>,
      [Record<string, unknown>, PolicyUpdate, PolicyUpdateOptions]
    >;
  };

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
  const policy = {
    extraBagPrice: 50,
    maxExtraBagsPerPassenger: 2,
  };
  const cabin = {
    cabinClass: 'Economy',
    baggageMaxWeightKg: 23,
    freeBaggageCount: 1,
  };

  let flight: TestFlight;
  let updatedFlight: TestFlight;

  beforeEach(async () => {
    flight = {
      _id: flightId,
      airlineId,
      cabins: [cabin],
    };
    updatedFlight = {
      ...flight,
      ...policy,
      toObject: jest.fn(() => ({ ...flight, ...policy })),
    };
    flightModel = {
      findById: jest.fn<Query<TestFlight | null>, [string]>(() =>
        query(flight),
      ),
      findOneAndUpdate: jest.fn<
        Query<TestFlight | null>,
        [Record<string, unknown>, PolicyUpdate, PolicyUpdateOptions]
      >(() => query(updatedFlight)),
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

  it('updates only extra-baggage policy and preserves cabin weight allowance', async () => {
    const result = await service.updateFlightBaggagePolicy(
      flightId.toString(),
      policy,
      user,
    );

    expect(result.extraBagPrice).toBe(policy.extraBagPrice);
    expect(result.maxExtraBagsPerPassenger).toBe(
      policy.maxExtraBagsPerPassenger,
    );
    expect(result.cabins[0].baggageMaxWeightKg).toBe(23);

    const [filter, update, options] =
      flightModel.findOneAndUpdate.mock.calls[0];
    expect(filter).toEqual({ _id: flightId, airlineId });
    expect(update.$set).toEqual(policy);
    expect(options).toEqual({ new: true, runValidators: true });
  });

  it('rejects invalid flight IDs and missing flights', async () => {
    await expect(
      service.updateFlightBaggagePolicy('invalid', policy, user),
    ).rejects.toThrow(BadRequestException);
    expect(flightModel.findById).not.toHaveBeenCalled();

    flightModel.findById.mockReturnValue(query(null));
    await expect(
      service.updateFlightBaggagePolicy(flightId.toString(), policy, user),
    ).rejects.toThrow(NotFoundException);
    expect(flightModel.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it('denies a moderator assigned to another airline', async () => {
    flight.airlineId = new Types.ObjectId();

    await expect(
      service.updateFlightBaggagePolicy(flightId.toString(), policy, user),
    ).rejects.toThrow(ForbiddenException);
    expect(flightModel.findOneAndUpdate).not.toHaveBeenCalled();
  });
});
