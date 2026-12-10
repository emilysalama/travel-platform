import { ConfigService } from '@nestjs/config';
import { Types } from 'mongoose';
import * as nodemailer from 'nodemailer';
import { AdminProvidersService } from '../admin/admin-providers.service';
import { ProviderType } from '../common/enums';
import { NotificationsService } from '../notifications/notifications.service';
import { NotificationType } from '../notifications/schemas/notification.schema';
import { MailService } from './mail.service';

jest.mock('nodemailer', () => ({
  createTransport: jest.fn(),
  getTestMessageUrl: jest.fn(),
}));

const mockedCreateTransport = nodemailer.createTransport as jest.Mock;
const mockedGetTestMessageUrl = nodemailer.getTestMessageUrl as jest.Mock;

function makeConfig(values: Record<string, string | undefined>): ConfigService {
  return {
    get: (key: string) => values[key],
  } as unknown as ConfigService;
}

describe('MailService (GEN-01-B)', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    jest.clearAllMocks();
    process.env = { ...originalEnv };
    delete process.env.SMTP_HOST;
    delete process.env.SMTP_PORT;
    delete process.env.SMTP_SECURE;
    delete process.env.SMTP_USER;
    delete process.env.SMTP_PASS;
    delete process.env.SMTP_FROM;
    delete process.env.FRONTEND_URL;
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it('acts as a safe no-op when SMTP_HOST is unset', async () => {
    const service = new MailService(makeConfig({}));

    expect(service.isEnabled()).toBe(false);
    expect(mockedCreateTransport).not.toHaveBeenCalled();

    const result = await service.sendMail({
      to: 'traveler@example.com',
      subject: 'Hello',
      text: 'Body',
    });

    expect(result).toEqual({ sent: false, skipped: true });
  });

  it('sends email via SMTP when SMTP_HOST is set and surfaces Ethereal preview URL', async () => {
    const sendMailMock = jest.fn().mockResolvedValue({ messageId: 'msg-123' });
    mockedCreateTransport.mockReturnValue({ sendMail: sendMailMock });
    mockedGetTestMessageUrl.mockReturnValue('https://ethereal.email/message/abc');

    const service = new MailService(
      makeConfig({
        SMTP_HOST: 'smtp.ethereal.email',
        SMTP_PORT: '587',
        SMTP_USER: 'ethereal-user',
        SMTP_PASS: 'ethereal-pass',
        SMTP_FROM: 'Travel Platform <noreply@test.local>',
      }),
    );

    expect(service.isEnabled()).toBe(true);
    expect(mockedCreateTransport).toHaveBeenCalledWith({
      host: 'smtp.ethereal.email',
      port: 587,
      secure: false,
      auth: { user: 'ethereal-user', pass: 'ethereal-pass' },
    });

    const result = await service.sendMail({
      to: 'traveler@example.com',
      subject: 'Booking confirmed',
      text: 'Your flight is confirmed.',
    });

    expect(sendMailMock).toHaveBeenCalledWith(
      expect.objectContaining({
        from: 'Travel Platform <noreply@test.local>',
        to: 'traveler@example.com',
        subject: 'Booking confirmed',
      }),
    );
    expect(result).toEqual({
      sent: true,
      messageId: 'msg-123',
      previewUrl: 'https://ethereal.email/message/abc',
    });
  });

  it('swallows SMTP delivery failures and never throws', async () => {
    const sendMailMock = jest.fn().mockRejectedValue(new Error('ECONNREFUSED'));
    mockedCreateTransport.mockReturnValue({ sendMail: sendMailMock });

    const service = new MailService(makeConfig({ SMTP_HOST: 'smtp.broken.local' }));
    const result = await service.sendMail({
      to: 'traveler@example.com',
      subject: 'Test',
      text: 'Test',
    });

    expect(result).toEqual({ sent: false, error: 'ECONNREFUSED' });
  });

  it('still saves in-app notifications when email dispatch fails', async () => {
    const userId = new Types.ObjectId();
    const createdNotification = { _id: new Types.ObjectId(), recipient: userId };
    const notificationModel = {
      create: jest.fn().mockResolvedValue(createdNotification),
    };
    const userModel = {
      find: jest.fn().mockReturnValue({
        select: jest.fn().mockReturnValue({
          lean: jest.fn().mockReturnValue({
            exec: jest.fn().mockRejectedValue(new Error('DB lookup failed')),
          }),
        }),
      }),
    };
    const mailService = {
      isEnabled: jest.fn().mockReturnValue(true),
      sendNotificationEmail: jest.fn(),
    } as unknown as MailService;

    const notifications = new NotificationsService(
      notificationModel as any,
      userModel as any,
      mailService,
    );

    const res = await notifications.createForUser({
      recipientId: userId,
      type: NotificationType.BOOKING_CONFIRMED,
      title: 'Booking confirmed',
      message: 'Your flight is confirmed.',
    });

    expect(res).toBe(createdNotification);
  });

  it('sends a moderator invitation email on createModerator without failing if mail throws', async () => {
    const hotelId = new Types.ObjectId().toHexString();
    const createdModeratorId = new Types.ObjectId();
    const userModel = {
      findOne: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue(null) }),
      create: jest.fn().mockResolvedValue({
        _id: createdModeratorId,
        name: 'Hotel Mod',
        email: 'mod@hotel.test',
        role: 'HOTEL_MODERATOR',
        status: 'ACTIVE',
        providerType: ProviderType.HOTEL,
        providerId: new Types.ObjectId(hotelId),
        mustChangePassword: true,
      }),
    };
    const hotelModel = {
      findById: jest.fn().mockReturnValue({
        exec: jest.fn().mockResolvedValue({ _id: hotelId, isActive: true }),
      }),
    };
    const airlineModel = {};
    const mailService = {
      sendModeratorInvitationEmail: jest.fn().mockImplementation(() => {
        throw new Error('SMTP exploded');
      }),
    } as unknown as MailService;

    const adminProviders = new AdminProvidersService(
      userModel as any,
      hotelModel as any,
      airlineModel as any,
      undefined,
      undefined,
      undefined,
      undefined,
      mailService,
    );

    const result = await adminProviders.createModerator({
      name: 'Hotel Mod',
      email: 'mod@hotel.test',
      providerType: ProviderType.HOTEL,
      providerId: hotelId,
    });

    expect(result.email).toBe('mod@hotel.test');
    expect(result.temporaryPassword).toBeTruthy();
    expect(mailService.sendModeratorInvitationEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'mod@hotel.test',
        name: 'Hotel Mod',
        providerType: ProviderType.HOTEL,
        temporaryPassword: result.temporaryPassword,
      }),
    );
  });
});
