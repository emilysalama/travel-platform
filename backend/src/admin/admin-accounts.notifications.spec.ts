import { ConflictException } from '@nestjs/common';
import { Types } from 'mongoose';
import { AccountStatus } from '../common/enums';
import { NotificationType } from '../notifications/schemas/notification.schema';
import { AdminAccountsService } from './admin-accounts.service';

describe('AdminAccountsService account status notifications (ACC-16)', () => {
  const userId = new Types.ObjectId();
  let userModel: { findOneAndUpdate: jest.Mock; findById: jest.Mock };
  let notifications: { createForUser: jest.Mock };
  let service: AdminAccountsService;

  const userDoc = (status: AccountStatus) => ({
    _id: userId,
    id: String(userId),
    name: 'Test User',
    email: 'user@example.com',
    role: 'user',
    status,
    createdAt: new Date(),
  });

  beforeEach(() => {
    userModel = { findOneAndUpdate: jest.fn(), findById: jest.fn() };
    notifications = { createForUser: jest.fn().mockResolvedValue(undefined) };
    service = new AdminAccountsService(userModel as any, notifications as any);
  });

  it('notifies the user when the account is suspended', async () => {
    userModel.findOneAndUpdate.mockResolvedValue(userDoc(AccountStatus.SUSPENDED));

    await service.suspend(String(userId));

    expect(notifications.createForUser).toHaveBeenCalledTimes(1);
    expect(notifications.createForUser).toHaveBeenCalledWith(
      expect.objectContaining({
        recipientId: userId,
        type: NotificationType.ACCOUNT_SUSPENDED,
        title: 'Account suspended',
        data: { accountId: String(userId), status: AccountStatus.SUSPENDED },
      }),
    );
  });

  it('notifies the user when the account is reactivated', async () => {
    userModel.findOneAndUpdate.mockResolvedValue(userDoc(AccountStatus.ACTIVE));

    const summary = await service.reactivate(String(userId));

    expect(summary.status).toBe(AccountStatus.ACTIVE);
    expect(notifications.createForUser).toHaveBeenCalledTimes(1);
    expect(notifications.createForUser).toHaveBeenCalledWith(
      expect.objectContaining({
        recipientId: userId,
        type: NotificationType.ACCOUNT_REACTIVATED,
        title: 'Account reactivated',
        data: { accountId: String(userId), status: AccountStatus.ACTIVE },
      }),
    );
  });

  it('sends no notification when the status did not change', async () => {
    userModel.findOneAndUpdate.mockResolvedValue(null);
    userModel.findById.mockResolvedValue(userDoc(AccountStatus.ACTIVE));

    await expect(service.reactivate(String(userId))).rejects.toBeInstanceOf(ConflictException);
    expect(notifications.createForUser).not.toHaveBeenCalled();
  });
});
