import { Injectable, Logger, NotFoundException, Optional } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { PaginationQueryDto } from '../common/dto/pagination-query.dto';
import { paginate } from '../common/utils/paginate';
import { MailService } from '../mail/mail.service';
import { User, UserDocument } from '../users/schemas/user.schema';
import { Notification, NotificationType } from './schemas/notification.schema';

export interface CreateNotificationInput {
  recipientId: Types.ObjectId;
  type: NotificationType;
  title: string;
  message: string;
  data?: Record<string, unknown>;
}

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    @InjectModel(Notification.name) private readonly notificationModel: Model<Notification>,
    @Optional() @InjectModel(User.name) private readonly userModel?: Model<UserDocument>,
    @Optional() private readonly mailService?: MailService,
  ) {}

  async listForUser(recipientId: Types.ObjectId, query: PaginationQueryDto) {
    return paginate(
      this.notificationModel,
      { recipient: recipientId },
      query.page,
      {
        select: '-recipient',
        sort: { createdAt: -1 },
      },
    );
  }

  async getUnreadCount(recipientId: Types.ObjectId): Promise<{ count: number }> {
    const count = await this.notificationModel.countDocuments({ recipient: recipientId, isRead: false }).exec();
    return { count };
  }

  async markAllAsRead(recipientId: Types.ObjectId): Promise<{ modifiedCount: number }> {
    const result = await this.notificationModel
      .updateMany(
        { recipient: recipientId, isRead: false },
        { $set: { isRead: true, readAt: new Date() } },
      )
      .exec();
    return { modifiedCount: result.modifiedCount ?? 0 };
  }

  async markAsRead(recipientId: Types.ObjectId, notificationId: string) {
    if (!Types.ObjectId.isValid(notificationId)) throw new NotFoundException('Notification not found');

    const notification = await this.notificationModel
      .findOneAndUpdate(
        { _id: notificationId, recipient: recipientId },
        { $set: { isRead: true, readAt: new Date() } },
        { new: true, runValidators: true },
      )
      .select('-recipient')
      .lean()
      .exec();
    if (!notification) throw new NotFoundException('Notification not found');
    return notification;
  }

  async createForUser(input: CreateNotificationInput) {
    try {
      const created = await this.notificationModel.create({
        recipient: input.recipientId,
        type: input.type,
        title: input.title,
        message: input.message,
        data: input.data,
      });
      this.dispatchNotificationEmails([input.recipientId], input.title, input.message);
      return created;
    } catch (error) {
      this.logger.error(
        `Failed to create ${input.type} notification for user ${input.recipientId.toString()}`,
        error instanceof Error ? error.stack : undefined,
      );
      return null;
    }
  }

  async createForUsers(recipientIds: Types.ObjectId[], notification: Omit<CreateNotificationInput, 'recipientId'>) {
    const uniqueRecipients = Array.from(new Map(recipientIds.map((id) => [String(id), id])).values());
    if (uniqueRecipients.length === 0) return [];

    try {
      const created = await this.notificationModel.insertMany(
        uniqueRecipients.map((recipientId) => ({ ...notification, recipient: recipientId })),
      );
      this.dispatchNotificationEmails(uniqueRecipients, notification.title, notification.message);
      return created;
    } catch (error) {
      this.logger.error(
        `Failed to create ${notification.type} notifications for ${uniqueRecipients.length} users`,
        error instanceof Error ? error.stack : undefined,
      );
      return [];
    }
  }

  private dispatchNotificationEmails(recipientIds: Types.ObjectId[], title: string, message: string): void {
    if (!this.mailService?.isEnabled() || !this.userModel || recipientIds.length === 0) return;

    void (async () => {
      try {
        const users = await this.userModel!
          .find({ _id: { $in: recipientIds } })
          .select('email name')
          .lean()
          .exec();

        for (const user of users) {
          if (!user.email) continue;
          this.mailService!.sendNotificationEmail({
            to: user.email,
            recipientName: user.name,
            title,
            message,
          });
        }
      } catch (error) {
        this.logger.warn(
          `Failed to dispatch notification emails: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    })();
  }
}
