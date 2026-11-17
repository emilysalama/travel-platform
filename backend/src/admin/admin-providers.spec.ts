
import {
  describe,
  beforeEach,
  it,
  expect,
  jest,
} from '@jest/globals';

import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';

import { Test } from '@nestjs/testing';
import { getModelToken } from '@nestjs/mongoose';
import * as bcrypt from 'bcrypt';

import {
  AccountStatus,
  ProviderType,
  Role,
} from '../common/enums';

import { User } from '../users/schemas/user.schema';
import { Hotel } from '../hotels/schemas/hotel.schema';
import { Airline } from '../airlines/schemas/airline.schema';

import {
  AdminProvidersService,
} from './admin-providers.service';

import {
  CreateProviderModeratorDto,
} from './dto/create-provider-moderator.dto';

describe('AdminProvidersService — ACC-13 and ACC-15', () => {
  let service: AdminProvidersService;

  let userModel: any;
  let hotelModel: any;
  let airlineModel: any;

  const hotelId = '507f1f77bcf86cd799439011';
  const airlineId = '507f1f77bcf86cd799439012';

  const hotelDto: CreateProviderModeratorDto = {
    name: 'Hotel Manager',
    email: 'manager@example.com',
    providerType: ProviderType.HOTEL,
    providerId: hotelId,
  };

  const airlineDto: CreateProviderModeratorDto = {
    name: 'Airline Manager',
    email: 'airline@example.com',
    providerType: ProviderType.AIRLINE,
    providerId: airlineId,
  };

  beforeEach(async () => {
    userModel = {
      findOne: jest.fn(() => ({
        exec: jest.fn(async () => null as any),
      })),
      create: jest.fn(async (data: any) => ({
        _id: hotelId,
        ...data,
      })),
    };

    hotelModel = {
      findById: jest.fn(() => ({
        exec: jest.fn(async () => ({
          _id: hotelId,
          isActive: true,
        }) as any),
      })),

      findOneAndUpdate: jest.fn(() => ({
        exec: jest.fn(async () => ({
          _id: hotelId,
          isActive: false,
        }) as any),
      })),
    };

    airlineModel = {
      findById: jest.fn(() => ({
        exec: jest.fn(async () => ({
          _id: airlineId,
        }) as any),
      })),
    };

    const module = await Test.createTestingModule({
      providers: [
        AdminProvidersService,
        {
          provide: getModelToken(User.name),
          useValue: userModel,
        },
        {
          provide: getModelToken(Hotel.name),
          useValue: hotelModel,
        },
        {
          provide: getModelToken(Airline.name),
          useValue: airlineModel,
        },
      ],
    }).compile();

    service = module.get(AdminProvidersService);
  });

  // ==========================================
  // ACC-13 — MODERATOR CREATION
  // ==========================================

  it('creates a hotel moderator with the correct role', async () => {
    const result = await service.createModerator(hotelDto);

    expect(result.role).toBe(Role.HOTEL_MODERATOR);
    expect(result.providerType).toBe(ProviderType.HOTEL);
    expect(result.providerId).toBe(hotelId);
    expect(result.status).toBe(AccountStatus.ACTIVE);
    expect(result.mustChangePassword).toBe(true);
    expect(result.temporaryPassword).toBeDefined();
  });

  it('creates an airline moderator with the correct role', async () => {
    const result = await service.createModerator(airlineDto);

    expect(result.role).toBe(Role.AIRLINE_MODERATOR);
    expect(result.providerType).toBe(ProviderType.AIRLINE);
    expect(result.providerId).toBe(airlineId);
    expect(result.mustChangePassword).toBe(true);
  });

  it('rejects a nonexistent hotel', async () => {
    hotelModel.findById = jest.fn(() => ({
      exec: jest.fn(async () => null),
    }));

    await expect(
      service.createModerator(hotelDto),
    ).rejects.toBeInstanceOf(NotFoundException);

    expect(userModel.create).not.toHaveBeenCalled();
  });

  it('rejects an inactive hotel', async () => {
    hotelModel.findById = jest.fn(() => ({
      exec: jest.fn(async () => ({
        _id: hotelId,
        isActive: false,
      })),
    }));

    await expect(
      service.createModerator(hotelDto),
    ).rejects.toBeInstanceOf(ConflictException);

    expect(userModel.create).not.toHaveBeenCalled();
  });

  it('rejects a nonexistent airline', async () => {
    airlineModel.findById = jest.fn(() => ({
      exec: jest.fn(async () => null),
    }));

    await expect(
      service.createModerator(airlineDto),
    ).rejects.toBeInstanceOf(NotFoundException);

    expect(userModel.create).not.toHaveBeenCalled();
  });

  it('rejects an existing email', async () => {
    userModel.findOne = jest.fn(() => ({
      exec: jest.fn(async () => ({
        email: hotelDto.email,
      })),
    }));

    await expect(
      service.createModerator(hotelDto),
    ).rejects.toBeInstanceOf(ConflictException);

    expect(userModel.create).not.toHaveBeenCalled();
  });

  it('hashes the temporary password and never returns the hash', async () => {
    let savedData: any;

    userModel.create = jest.fn(async (data: any) => {
      savedData = data;
      return {
        _id: hotelId,
        ...data,
      };
    });

    const result = await service.createModerator(hotelDto);

    expect(savedData.passwordHash).toBeDefined();

    expect(
      await bcrypt.compare(
        result.temporaryPassword,
        savedData.passwordHash,
      ),
    ).toBe(true);

    expect(result).not.toHaveProperty('passwordHash');
    expect(savedData.mustChangePassword).toBe(true);
  });

  it('handles duplicate email database errors', async () => {
    userModel.create = jest.fn(async () => {
      throw { code: 11000 };
    });

    await expect(
      service.createModerator(hotelDto),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  // ==========================================
  // ACC-15 — HOTEL PROVIDER STATUS
  // ==========================================

  it('deactivates an active hotel', async () => {
    const result = await service.deactivateHotel(hotelId);

    expect(result.hotelId).toBe(hotelId);
    expect(result.isActive).toBe(false);

    expect(hotelModel.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: hotelId, isActive: true },
      { $set: { isActive: false } },
      { new: true, runValidators: true },
    );
  });

  it('reactivates an inactive hotel', async () => {
    hotelModel.findById = jest.fn(() => ({
      exec: jest.fn(async () => ({
        _id: hotelId,
        isActive: false,
      })),
    }));

    hotelModel.findOneAndUpdate = jest.fn(() => ({
      exec: jest.fn(async () => ({
        _id: hotelId,
        isActive: true,
      })),
    }));

    const result = await service.reactivateHotel(hotelId);

    expect(result.hotelId).toBe(hotelId);
    expect(result.isActive).toBe(true);

    expect(hotelModel.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: hotelId, isActive: false },
      { $set: { isActive: true } },
      { new: true, runValidators: true },
    );
  });

  it('rejects an invalid hotel ID', async () => {
    await expect(
      service.deactivateHotel('invalid-id'),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(hotelModel.findById).not.toHaveBeenCalled();
  });

  it('rejects deactivation when the hotel does not exist', async () => {
    hotelModel.findById = jest.fn(() => ({
      exec: jest.fn(async () => null),
    }));

    await expect(
      service.deactivateHotel(hotelId),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('rejects deactivation of an already inactive hotel', async () => {
    hotelModel.findById = jest.fn(() => ({
      exec: jest.fn(async () => ({
        _id: hotelId,
        isActive: false,
      })),
    }));

    await expect(
      service.deactivateHotel(hotelId),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('rejects reactivation of an already active hotel', async () => {
    await expect(
      service.reactivateHotel(hotelId),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('rejects a concurrent hotel status change', async () => {
    hotelModel.findOneAndUpdate = jest.fn(() => ({
      exec: jest.fn(async () => null),
    }));

    await expect(
      service.deactivateHotel(hotelId),
    ).rejects.toBeInstanceOf(ConflictException);
  });
});
