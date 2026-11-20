import { Logger } from '@nestjs/common';
import { Model, Types } from 'mongoose';
import { Notification, NotificationType } from './schemas/notification.schema';
import { NotificationsService } from './notifications.service';

describe('NotificationsService persistence', () => {
  let service: NotificationsService;
  let notificationModel: { create: jest.Mock; insertMany: jest.Mock };
  let loggerError: jest.SpyInstance;

  const recipientId = new Types.ObjectId();
  const notification = {
    type: NotificationType.ACCOUNT_SUSPENDED,
    title: 'Account suspended',
    message: 'Your account has been suspended.',
    data: { accountId: new Types.ObjectId().toString() },
  };

  beforeEach(() => {
    notificationModel = { create: jest.fn(), insertMany: jest.fn() };
    service = new NotificationsService(notificationModel as unknown as Model<Notification>);
    loggerError = jest.spyOn(Logger.prototype, 'error').mockImplementation();
  });

  afterEach(() => jest.restoreAllMocks());

  it('logs and absorbs a failed single-recipient write', async () => {
    const databaseError = new Error('database unavailable');
    notificationModel.create.mockRejectedValue(databaseError);

    const result = await service.createForUser({ recipientId, ...notification });

    expect(result).toBeNull();
    expect(loggerError).toHaveBeenCalledWith(
      expect.stringContaining('Failed to create account_suspended notification'),
      databaseError.stack,
    );
  });

  it('logs and absorbs a failed multi-recipient write', async () => {
    const secondRecipientId = new Types.ObjectId();
    const databaseError = new Error('database unavailable');
    notificationModel.insertMany.mockRejectedValue(databaseError);

    const result = await service.createForUsers([recipientId, secondRecipientId], notification);

    expect(result).toEqual([]);
    expect(loggerError).toHaveBeenCalledWith(
      'Failed to create account_suspended notifications for 2 users',
      databaseError.stack,
    );
  });

  it('returns an empty list without writing when there are no recipients', async () => {
    await expect(service.createForUsers([], notification)).resolves.toEqual([]);
    expect(notificationModel.insertMany).not.toHaveBeenCalled();
  });
});
