import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Test, TestingModule } from '@nestjs/testing';
import { ProviderType, Role } from '../common/enums';
import type { AuthUser } from '../auth/auth-user.interface';
import { Airline } from './schemas/airline.schema';
import { AirlinesService } from './airlines.service';

describe('AirlinesService', () => {
  let service: AirlinesService;
  let airlineModel: any;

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
      create: jest.fn(),
      findByIdAndUpdate: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AirlinesService,
        { provide: getModelToken(Airline.name), useValue: airlineModel },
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
      logo: undefined,
    });
  });

  it('maps duplicate airline codes to a conflict', async () => {
    airlineModel.create.mockRejectedValue({ code: 11000 });
    await expect(
      service.create({ name: 'Cairo Air', code: 'CA' }),
    ).rejects.toThrow(ConflictException);
  });

  it('updates only the authenticated moderator’s assigned airline', async () => {
    const updated = { _id: 'airline-1', name: 'New name', code: 'CA' };
    airlineModel.findByIdAndUpdate.mockReturnValue({
      lean: () => ({ exec: jest.fn().mockResolvedValue(updated) }),
    });

    await expect(
      service.updateMyAirline(moderator, { name: 'New name' }),
    ).resolves.toEqual(updated);
    expect(airlineModel.findByIdAndUpdate).toHaveBeenCalledWith(
      'airline-1',
      { $set: { name: 'New name' } },
      { new: true, runValidators: true },
    );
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
});
