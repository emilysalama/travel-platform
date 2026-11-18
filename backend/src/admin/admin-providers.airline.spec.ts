
import {
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals';

import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';

import { Types } from 'mongoose';

import { ProviderType } from '../common/enums';

import { AdminProvidersService } from './admin-providers.service';

describe('AdminProvidersService - Airline ACC-15', () => {
  const airlineId = '507f1f77bcf86cd799439012';

  let service: AdminProvidersService;

  let airline: {
    _id: Types.ObjectId;
    isActive?: boolean;
  } | null;

  let simulateRace: boolean;
  let airlineModel: any;
  let userModel: any;

  beforeEach(() => {
    airline = {
      _id: new Types.ObjectId(airlineId),
      isActive: true,
    };

    simulateRace = false;

    airlineModel = {
      findById: jest.fn((_id: string) => ({
        exec: jest.fn(async () => airline),
      })),

      findOneAndUpdate: jest.fn(
        (filter: any, update: any, _options: any) => ({
          exec: jest.fn(async () => {
            if (!airline || simulateRace) {
              return null;
            }

            const currentStatus = airline.isActive;

            if (
              filter.isActive === false &&
              currentStatus !== false
            ) {
              return null;
            }

            if (
              filter.isActive?.$ne === false &&
              currentStatus === false
            ) {
              return null;
            }

            airline.isActive = update.$set.isActive;

            return airline;
          }),
        }),
      ),
    };

    userModel = {
      findOne: jest.fn(() => ({
        exec: jest.fn(async () => null),
      })),
      create: jest.fn(async (_data: any) => ({})),
    };

    service = new AdminProvidersService(
      userModel as any,
      {} as any,
      airlineModel as any,
    );
  });

  it('deactivates an active airline', async () => {
    const result = await service.deactivateAirline(airlineId);

    expect(result.airlineId).toBe(airlineId);
    expect(result.isActive).toBe(false);

    expect(airlineModel.findOneAndUpdate).toHaveBeenCalledWith(
      {
        _id: airlineId,
        isActive: { $ne: false },
      },
      {
        $set: { isActive: false },
      },
      {
        new: true,
        runValidators: true,
      },
    );
  });

  it('reactivates an inactive airline', async () => {
    airline!.isActive = false;

    const result = await service.reactivateAirline(airlineId);

    expect(result.airlineId).toBe(airlineId);
    expect(result.isActive).toBe(true);

    expect(airlineModel.findOneAndUpdate).toHaveBeenCalledWith(
      {
        _id: airlineId,
        isActive: false,
      },
      {
        $set: { isActive: true },
      },
      {
        new: true,
        runValidators: true,
      },
    );
  });

  it('deactivates a legacy airline without isActive', async () => {
    delete airline!.isActive;

    const result = await service.deactivateAirline(airlineId);

    expect(result.isActive).toBe(false);
  });

  it('rejects an invalid airline ID', async () => {
    await expect(
      service.deactivateAirline('invalid-id'),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(airlineModel.findById).not.toHaveBeenCalled();
  });

  it('rejects a nonexistent airline', async () => {
    airline = null;

    await expect(
      service.deactivateAirline(airlineId),
    ).rejects.toBeInstanceOf(NotFoundException);

    expect(airlineModel.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it('rejects deactivation of an inactive airline', async () => {
    airline!.isActive = false;

    await expect(
      service.deactivateAirline(airlineId),
    ).rejects.toBeInstanceOf(ConflictException);

    expect(airlineModel.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it('rejects reactivation of an already active airline', async () => {
    await expect(
      service.reactivateAirline(airlineId),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('handles a concurrent airline status change', async () => {
    simulateRace = true;

    await expect(
      service.deactivateAirline(airlineId),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('rejects moderator creation for an inactive airline', async () => {
    airline!.isActive = false;

    await expect(
      service.createModerator({
        name: 'Airline Manager',
        email: 'manager@example.com',
        providerType: ProviderType.AIRLINE,
        providerId: airlineId,
      }),
    ).rejects.toBeInstanceOf(ConflictException);

    expect(userModel.create).not.toHaveBeenCalled();
  });

  it('treats a legacy airline as active during moderator validation', async () => {
    delete airline!.isActive;

    userModel.create = jest.fn(async (data: any) => ({
      _id: new Types.ObjectId(),
      ...data,
    }));

    const result = await service.createModerator({
      name: 'Airline Manager',
      email: 'manager@example.com',
      providerType: ProviderType.AIRLINE,
      providerId: airlineId,
    });

    expect(result.providerType).toBe(ProviderType.AIRLINE);
    expect(result.providerId).toBe(airlineId);
    expect(result.mustChangePassword).toBe(true);
  });
});
