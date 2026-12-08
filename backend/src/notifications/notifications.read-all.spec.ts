import { Logger } from '@nestjs/common';
import { Model, Types } from 'mongoose';
import { NotificationsService } from './notifications.service';
import { Notification } from './schemas/notification.schema';

describe('NotificationsService.markAllAsRead', () => {
  it('marks all unread notifications for the recipient as read', async () => {
    const exec = jest.fn().mockResolvedValue({ modifiedCount: 4 });
    const updateMany = jest.fn().mockReturnValue({ exec });
    const service = new NotificationsService({ updateMany } as unknown as Model<Notification>);
    const recipientId = new Types.ObjectId();

    jest.spyOn(Logger.prototype, 'error').mockImplementation();

    const result = await service.markAllAsRead(recipientId);

    expect(updateMany).toHaveBeenCalledWith(
      { recipient: recipientId, isRead: false },
      { $set: { isRead: true, readAt: expect.any(Date) } },
    );
    expect(result).toEqual({ modifiedCount: 4 });
  });
});