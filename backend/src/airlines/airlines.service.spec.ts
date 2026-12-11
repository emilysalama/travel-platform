import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Test, TestingModule } from '@nestjs/testing';
import { ProviderType, Role } from '../common/enums';
import type { AuthUser } from '../auth/auth-user.interface';
import { ImageUploadContext } from '../uploads/uploads.constants';
import { Types } from 'mongoose';
import { FlightStatus } from '../common/enums';
import { Flight } from '../flights/schemas/flight.schema';
import { Airline } from './schemas/airline.schema';
import { AirlinesService } from './airlines.service';
import { UploadsService } from '../uploads/uploads.service';

type AirlineRecord = {
  _id?: string;
  name: string;
  code: string;
  logo?: string;
  isActive?: boolean;
  extraBagPrice?: number;
  maxExtraBagsPerPassenger?: number;
};

type TestQuery<T> = {
  select: jest.Mock<TestQuery<T>, [string]>;
  lean: jest.Mock<TestQuery<T>, []>;
  exec: jest.Mock<Promise<T>, []>;
};

const createQuery = <T>(value: T): TestQuery<T> => {
  const query: TestQuery<T> = {
    select: jest.fn<TestQuery<T>, [string]>(),
    lean: jest.fn<TestQuery<T>, []>(),
    exec: jest.fn<Promise<T>, []>().mockResolvedValue(value),
  };
  query.select.mockReturnValue(query);
  query.lean.mockReturnValue(query);
  return query;
};

type AirlineModelMock = {
  create: jest.Mock<Promise<{ toObject: () => AirlineRecord }>, [object]>;
  findById: jest.Mock<TestQuery<AirlineRecord | null>, [string]>;
  findByIdAndUpdate: jest.Mock<
    TestQuery<AirlineRecord | null>,
    [string, Record<string, unknown>, { new: true; runValidators: true }]
  >;
};

describe('AirlinesService', () => {
  let service: AirlinesService;
  let airlineModel: AirlineModelMock;
  let flightModel: {
    updateMany: jest.Mock<
      { exec: jest.Mock<Promise<unknown>, []> },
      [Record<string, unknown>, Record<string, unknown>]
    >;
  };
  let uploadsService: {
    saveImages: jest.Mock<
      Promise<{ files: Array<{ filename: string; url: string }> }>,
      [ImageUploadContext, Express.Multer.File[]]
    >;
    removeImage: jest.Mock<Promise<void>, [string]>;
  };

  const moderator: AuthUser = {
    id: 'user-1',
    name: 'Airline Moderator',
    email: 'moderator@example.test',
    role: Role.AIRLINE_MODERATOR,
    providerType: ProviderType.AIRLINE,
    providerId: 'airline-1',
    mustChangePassword: false,
  };
  beforeEach(async () => {
    airlineModel = {
      create: jest.fn<Promise<{ toObject: () => AirlineRecord }>, [object]>(),
      findById: jest
        .fn<TestQuery<AirlineRecord | null>, [string]>()
        .mockReturnValue(
          createQuery({ _id: 'airline-1', name: 'Cairo Air', code: 'CA' }),
        ),
      findByIdAndUpdate: jest.fn<
        TestQuery<AirlineRecord | null>,
        [string, Record<string, unknown>, { new: true; runValidators: true }]
      >(),
    };

    flightModel = {
      updateMany: jest
        .fn<
          { exec: jest.Mock<Promise<unknown>, []> },
          [Record<string, unknown>, Record<string, unknown>]
        >()
        .mockReturnValue({
          exec: jest.fn<Promise<unknown>, []>().mockResolvedValue({}),
        }),
    };

    uploadsService = {
      saveImages: jest
        .fn<
          Promise<{ files: Array<{ filename: string; url: string }> }>,
          [ImageUploadContext, Express.Multer.File[]]
        >()
        .mockResolvedValue({ files: [] }),
      removeImage: jest
        .fn<Promise<void>, [string]>()
        .mockResolvedValue(undefined),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AirlinesService,
        { provide: getModelToken(Airline.name), useValue: airlineModel },
        { provide: getModelToken(Flight.name), useValue: flightModel },
        { provide: UploadsService, useValue: uploadsService },
      ],
    }).compile();

    service = module.get(AirlinesService);
  });

  it('creates a profile and returns its saved representation', async () => {
    const saved = { _id: 'airline-1', name: 'Cairo Air', code: 'CA' };
    airlineModel.create.mockResolvedValue({ toObject: () => saved });

    await expect(
      service.create({ name: 'Cairo Air', code: 'CA' }),
    ).resolves.toEqual(saved);
    expect(airlineModel.create).toHaveBeenCalledWith({
      name: 'Cairo Air',
      code: 'CA',
    });
  });

  it('maps duplicate airline codes to a conflict', async () => {
    airlineModel.create.mockRejectedValue({ code: 11000 });
    await expect(
      service.create({ name: 'Cairo Air', code: 'CA' }),
    ).rejects.toThrow(ConflictException);
  });

  it('returns only public profile fields by airline ID', async () => {
    const objectId = '65a1b2c3d4e5f67890123456';
    const query = createQuery<AirlineRecord | null>({
      _id: objectId,
      name: 'Cairo Air',
      code: 'CA',
      logo: '/api/uploads/images/logo.png',
      isActive: false,
    });
    airlineModel.findById.mockReturnValue(query);

    await expect(service.getPublicById(objectId)).resolves.toEqual({
      id: objectId,
      name: 'Cairo Air',
      code: 'CA',
      logo: '/api/uploads/images/logo.png',
      extraBagPrice: 0,
      maxExtraBagsPerPassenger: 0,
      cancellationPolicy: [],
    });
    expect(airlineModel.findById).toHaveBeenCalledWith(objectId);
    expect(query.select).toHaveBeenCalledWith(
      'name code logo extraBagPrice maxExtraBagsPerPassenger cancellationPolicy',
    );
  });

  it('rejects an invalid ID and reports a missing airline', async () => {
    try {
      await service.getPublicById('invalid');
      fail('Expected invalid airline ID to be rejected');
    } catch (error) {
      expect(error).toBeInstanceOf(BadRequestException);
    }
    expect(airlineModel.findById).not.toHaveBeenCalled();

    const missingQuery = createQuery<AirlineRecord | null>(null);
    airlineModel.findById.mockReturnValue(missingQuery);
    try {
      await service.getPublicById('65a1b2c3d4e5f67890123456');
      fail('Expected missing airline to be rejected');
    } catch (error) {
      expect(error).toBeInstanceOf(NotFoundException);
    }
  });

  it('updates only the authenticated moderator’s assigned airline', async () => {
    const updated = { _id: 'airline-1', name: 'New name', code: 'CA' };
    airlineModel.findByIdAndUpdate.mockReturnValue(createQuery(updated));

    await expect(
      service.updateMyAirline(moderator, { name: 'New name' }),
    ).resolves.toEqual(updated);
    expect(airlineModel.findByIdAndUpdate).toHaveBeenCalledWith(
      'airline-1',
      { $set: { name: 'New name' } },
      { new: true, runValidators: true },
    );
  });

  it('uploads a logo through GEN-08 and attaches it to the moderator’s airline', async () => {
    const logo = '/api/uploads/images/550e8400-e29b-41d4-a716-446655440000.png';
    const file = { originalname: 'logo.png' } as Express.Multer.File;
    uploadsService.saveImages.mockResolvedValue({
      files: [
        { filename: '550e8400-e29b-41d4-a716-446655440000.png', url: logo },
      ],
    });
    airlineModel.findByIdAndUpdate.mockReturnValue(
      createQuery({ _id: 'airline-1', name: 'Cairo Air', code: 'CA', logo }),
    );

    await expect(
      service.uploadMyAirlineLogo(moderator, file),
    ).resolves.toMatchObject({ logo });
    expect(uploadsService.saveImages).toHaveBeenCalledWith(
      ImageUploadContext.AIRLINE_LOGO,
      [file],
    );
    expect(airlineModel.findByIdAndUpdate).toHaveBeenCalledWith(
      'airline-1',
      { $set: { logo } },
      { new: true, runValidators: true },
    );
  });

  it('rejects a user who is not an airline moderator before uploading a logo', async () => {
    await expect(
      service.uploadMyAirlineLogo(
        { ...moderator, role: Role.USER },
        {} as Express.Multer.File,
      ),
    ).rejects.toThrow(ForbiddenException);
    expect(uploadsService.saveImages).not.toHaveBeenCalled();
    expect(airlineModel.findByIdAndUpdate).not.toHaveBeenCalled();
  });
  it('rejects a user who is not an airline moderator', async () => {
    await expect(
      service.updateMyAirline(
        { ...moderator, role: Role.USER },
        { name: 'New name' },
      ),
    ).rejects.toThrow(ForbiddenException);
    expect(airlineModel.findByIdAndUpdate).not.toHaveBeenCalled();
  });

  it('rejects an incorrectly assigned provider type', async () => {
    await expect(
      service.updateMyAirline(
        { ...moderator, providerType: ProviderType.HOTEL },
        { name: 'New name' },
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('rejects an empty update', async () => {
    await expect(service.updateMyAirline(moderator, {})).rejects.toThrow(
      BadRequestException,
    );
  });

  describe('airline-level policies (FLT-08, FLT-09)', () => {
    const airlineId = new Types.ObjectId().toString();
    const owner: AuthUser = { ...moderator, providerId: airlineId };

    it('saves the baggage policy on the airline and copies it to its future Scheduled flights', async () => {
      airlineModel.findByIdAndUpdate.mockReturnValue(
        createQuery<AirlineRecord | null>({
          _id: airlineId,
          name: 'Cairo Air',
          code: 'CA',
          extraBagPrice: 200,
          maxExtraBagsPerPassenger: 2,
        }),
      );

      const result = await service.setBaggagePolicy(
        airlineId,
        { extraBagPrice: 200, maxExtraBagsPerPassenger: 2 },
        owner,
      );

      expect(result).toMatchObject({
        id: airlineId,
        extraBagPrice: 200,
        maxExtraBagsPerPassenger: 2,
        cancellationPolicy: [],
      });
      const [, update] = airlineModel.findByIdAndUpdate.mock.calls[0];
      expect(update).toEqual({
        $set: { extraBagPrice: 200, maxExtraBagsPerPassenger: 2 },
      });
      const [filter, flightUpdate] = flightModel.updateMany.mock.calls[0];
      expect(String(filter.airlineId)).toBe(airlineId);
      expect(filter.status).toBe(FlightStatus.SCHEDULED);
      expect(filter.departureTimeUtc).toEqual({ $gt: expect.any(Date) });
      expect(flightUpdate).toEqual({
        $set: { extraBagPrice: 200, maxExtraBagsPerPassenger: 2 },
      });
    });

    it('saves cancellation tiers highest threshold first and copies them to flights', async () => {
      airlineModel.findByIdAndUpdate.mockReturnValue(
        createQuery<AirlineRecord | null>({
          _id: airlineId,
          name: 'Cairo Air',
          code: 'CA',
        }),
      );
      const tiers = [
        { daysBeforeDeparture: 1, refundPercentage: 20 },
        { daysBeforeDeparture: 7, refundPercentage: 100 },
        { daysBeforeDeparture: 3, refundPercentage: 50 },
      ];

      await service.setCancellationPolicy(
        airlineId,
        { cancellationPolicy: tiers },
        owner,
      );

      const expected = {
        $set: {
          cancellationPolicy: [
            { daysBeforeDeparture: 7, refundPercentage: 100 },
            { daysBeforeDeparture: 3, refundPercentage: 50 },
            { daysBeforeDeparture: 1, refundPercentage: 20 },
          ],
        },
      };
      expect(airlineModel.findByIdAndUpdate.mock.calls[0][1]).toEqual(expected);
      expect(flightModel.updateMany.mock.calls[0][1]).toEqual(expected);
    });

    it('rejects duplicate thresholds before writing', async () => {
      await expect(
        service.setCancellationPolicy(
          airlineId,
          {
            cancellationPolicy: [
              { daysBeforeDeparture: 3, refundPercentage: 50 },
              { daysBeforeDeparture: 3, refundPercentage: 20 },
            ],
          },
          owner,
        ),
      ).rejects.toThrow(BadRequestException);
      expect(airlineModel.findByIdAndUpdate).not.toHaveBeenCalled();
      expect(flightModel.updateMany).not.toHaveBeenCalled();
    });

    it('rejects the moderator of another airline and invalid IDs', async () => {
      await expect(
        service.setBaggagePolicy(
          new Types.ObjectId().toString(),
          { extraBagPrice: 200, maxExtraBagsPerPassenger: 2 },
          owner,
        ),
      ).rejects.toThrow(ForbiddenException);
      await expect(
        service.setBaggagePolicy(
          'invalid',
          { extraBagPrice: 200, maxExtraBagsPerPassenger: 2 },
          owner,
        ),
      ).rejects.toThrow(BadRequestException);
      expect(airlineModel.findByIdAndUpdate).not.toHaveBeenCalled();
    });

    it('reports a missing airline without touching flights', async () => {
      airlineModel.findByIdAndUpdate.mockReturnValue(
        createQuery<AirlineRecord | null>(null),
      );
      await expect(
        service.setBaggagePolicy(
          airlineId,
          { extraBagPrice: 200, maxExtraBagsPerPassenger: 2 },
          owner,
        ),
      ).rejects.toThrow(NotFoundException);
      expect(flightModel.updateMany).not.toHaveBeenCalled();
    });
  });
});
