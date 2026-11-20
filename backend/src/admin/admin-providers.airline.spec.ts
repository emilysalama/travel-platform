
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

import {
  AccountStatus,
  BookingStatus,
  ProviderType,
  Role,
} from '../common/enums';

import {
  AuditAction,
  AuditTargetType,
} from '../audit/schemas/audit-log.schema';

import { NotificationType } from '../notifications/schemas/notification.schema';

import { AdminProvidersService } from './admin-providers.service';

describe('AdminProvidersService - Airline ACC-15', () => {
  const airlineId = '507f1f77bcf86cd799439012';
  const adminId = '507f1f77bcf86cd799439013';
  const moderatorId = '507f1f77bcf86cd799439014';
  const customerId = '507f1f77bcf86cd799439015';

  let service: AdminProvidersService;

  let airline: {
    _id: Types.ObjectId;
    name: string;
    isActive?: boolean;
  } | null;

  let simulateRace: boolean;

  let airlineModel: any;
  let userModel: any;
  let flightBookingModel: any;
  let auditService: any;
  let notificationsService: any;

  let moderators: any[];
  let confirmedBookingUserIds: Types.ObjectId[];

  beforeEach(() => {
    airline = {
      _id: new Types.ObjectId(airlineId),
      name: 'Test Airways',
      isActive: true,
    };

    simulateRace = false;
    moderators = [];
    confirmedBookingUserIds = [];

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

      find: jest.fn((_filter: any) => ({
        select: jest.fn((_fields: string) => ({
          lean: jest.fn(() => ({
            exec: jest.fn(async () => moderators),
          })),
        })),
      })),

      create: jest.fn(async (_data: any) => ({})),
    };

    flightBookingModel = {
      distinct: jest.fn(
        (_field: string, _filter: any) => ({
          exec: jest.fn(
            async () => confirmedBookingUserIds,
          ),
        }),
      ),
    };

    auditService = {
      recordAdminAction: jest.fn(
        async (_action: any) => ({}),
      ),
    };

    notificationsService = {
      createForUsers: jest.fn(
        async (_recipients: any[], _notification: any) => ({}),
      ),
    };

    service = new AdminProvidersService(
      userModel as any,
      {} as any,
      airlineModel as any,
      undefined,
      notificationsService as any,
      auditService as any,
      flightBookingModel as any,
    );
  });

  // ==========================================
  // EXISTING ACC-15 AIRLINE TESTS
  // ==========================================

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

  // ==========================================
  // NEW ACC-15 - AUDIT LOGGING
  // ==========================================

  it('records an audit log when an admin deactivates an airline', async () => {
    await service.deactivateAirline(airlineId, adminId);

    expect(
      auditService.recordAdminAction,
    ).toHaveBeenCalledTimes(1);

    expect(
      auditService.recordAdminAction,
    ).toHaveBeenCalledWith({
      actorId: new Types.ObjectId(adminId),
      action: AuditAction.PROVIDER_DEACTIVATED,
      targetType: AuditTargetType.AIRLINE,
      targetId: new Types.ObjectId(airlineId),
      details: {
        isActive: false,
      },
    });
  });

  it('records an audit log when an admin reactivates an airline', async () => {
    airline!.isActive = false;

    await service.reactivateAirline(airlineId, adminId);

    expect(
      auditService.recordAdminAction,
    ).toHaveBeenCalledTimes(1);

    expect(
      auditService.recordAdminAction,
    ).toHaveBeenCalledWith({
      actorId: new Types.ObjectId(adminId),
      action: AuditAction.PROVIDER_REACTIVATED,
      targetType: AuditTargetType.AIRLINE,
      targetId: new Types.ObjectId(airlineId),
      details: {
        isActive: true,
      },
    });
  });

  // ==========================================
  // NEW ACC-15 - NOTIFICATIONS
  // ==========================================

  it('notifies moderators and confirmed booking customers when an airline is deactivated', async () => {
    moderators = [
      {
        _id: new Types.ObjectId(moderatorId),
      },
    ];

    confirmedBookingUserIds = [
      new Types.ObjectId(customerId),
    ];

    await service.deactivateAirline(airlineId, adminId);

    expect(userModel.find).toHaveBeenCalledWith({
      providerType: ProviderType.AIRLINE,
      providerId: new Types.ObjectId(airlineId),
      role: Role.AIRLINE_MODERATOR,
      status: AccountStatus.ACTIVE,
    });

    expect(flightBookingModel.distinct).toHaveBeenCalledWith(
      'user',
      {
        'segments.airlineId': new Types.ObjectId(airlineId),
        status: BookingStatus.CONFIRMED,
      },
    );

    expect(
      notificationsService.createForUsers,
    ).toHaveBeenCalledTimes(1);

    expect(
      notificationsService.createForUsers,
    ).toHaveBeenCalledWith(
      [
        new Types.ObjectId(moderatorId),
        new Types.ObjectId(customerId),
      ],
      {
        type: NotificationType.PROVIDER_SUSPENDED,
        title: 'Airline deactivated',
        message:
          'Airline Test Airways has been deactivated. Existing confirmed bookings remain valid.',
        data: {
          providerType: ProviderType.AIRLINE,
          providerId: airlineId,
          isActive: false,
        },
      },
    );
  });

  it('notifies moderators and confirmed booking customers when an airline is reactivated', async () => {
    airline!.isActive = false;

    moderators = [
      {
        _id: new Types.ObjectId(moderatorId),
      },
    ];

    confirmedBookingUserIds = [
      new Types.ObjectId(customerId),
    ];

    await service.reactivateAirline(airlineId, adminId);

    expect(
      notificationsService.createForUsers,
    ).toHaveBeenCalledTimes(1);

    expect(
      notificationsService.createForUsers,
    ).toHaveBeenCalledWith(
      [
        new Types.ObjectId(moderatorId),
        new Types.ObjectId(customerId),
      ],
      {
        type: NotificationType.PROVIDER_REACTIVATED,
        title: 'Airline reactivated',
        message: 'Airline Test Airways has been reactivated.',
        data: {
          providerType: ProviderType.AIRLINE,
          providerId: airlineId,
          isActive: true,
        },
      },
    );
  });

  // ==========================================
  // NEW ACC-15 - FAILURE SAFETY
  // ==========================================

  it('does not audit or notify when airline status update fails', async () => {
    simulateRace = true;

    await expect(
      service.deactivateAirline(airlineId, adminId),
    ).rejects.toBeInstanceOf(ConflictException);

    expect(
      auditService.recordAdminAction,
    ).not.toHaveBeenCalled();

    expect(
      notificationsService.createForUsers,
    ).not.toHaveBeenCalled();
  });
});
