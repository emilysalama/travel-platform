import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash } from 'crypto';
import { Types } from 'mongoose';
import { AccountStatus, Role } from '../common/enums';
import { MailService } from '../mail/mail.service';
import { AuthService } from './auth.service';
import {
  assertEmailVerified,
  isEmailVerificationRequired,
  isUserEmailVerified,
} from './email-verification.util';

const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');

function makeConfig(values: Record<string, string | undefined>): ConfigService {
  return {
    get: (key: string) => values[key],
  } as unknown as ConfigService;
}

describe('Email verification (ACC-02)', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    jest.clearAllMocks();
    process.env = { ...originalEnv };
    delete process.env.REQUIRE_EMAIL_VERIFICATION;
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it('defaults REQUIRE_EMAIL_VERIFICATION to false and treats missing emailVerified as verified', () => {
    expect(isEmailVerificationRequired(makeConfig({}))).toBe(false);
    expect(isEmailVerificationRequired(makeConfig({ REQUIRE_EMAIL_VERIFICATION: 'false' }))).toBe(false);
    expect(isEmailVerificationRequired(makeConfig({ REQUIRE_EMAIL_VERIFICATION: 'true' }))).toBe(true);

    expect(isUserEmailVerified({})).toBe(true);
    expect(isUserEmailVerified({ emailVerified: undefined })).toBe(true);
    expect(isUserEmailVerified({ emailVerified: true })).toBe(true);
    expect(isUserEmailVerified({ emailVerified: false })).toBe(false);
  });

  it('registers users as verified without sending email when REQUIRE_EMAIL_VERIFICATION is false', async () => {
    const userModel = {
      exists: jest.fn().mockResolvedValue(null),
      create: jest.fn().mockImplementation(async (doc) => ({
        id: new Types.ObjectId().toHexString(),
        ...doc,
        createdAt: new Date(),
      })),
    };
    const jwt = { signAsync: jest.fn() };
    const mailService = {
      getFrontendUrl: jest.fn().mockReturnValue('http://localhost:3001'),
      sendVerificationEmail: jest.fn(),
    } as unknown as MailService;

    const auth = new AuthService(
      userModel as any,
      jwt as any,
      mailService,
      makeConfig({ REQUIRE_EMAIL_VERIFICATION: 'false' }),
    );

    const res = await auth.register({
      name: 'Existing Flow User',
      email: 'flow@example.com',
      password: 'Password123',
      consentAccepted: true,
    });

    expect(res.emailVerified).toBe(true);
    expect(userModel.create).toHaveBeenCalledWith(
      expect.objectContaining({ emailVerified: true }),
    );
    expect(mailService.sendVerificationEmail).not.toHaveBeenCalled();
  });

  it('registers users as unverified and emails a hashed verification link when REQUIRE_EMAIL_VERIFICATION=true', async () => {
    const userModel = {
      exists: jest.fn().mockResolvedValue(null),
      create: jest.fn().mockImplementation(async (doc) => ({
        id: new Types.ObjectId().toHexString(),
        ...doc,
        createdAt: new Date(),
      })),
    };
    const jwt = { signAsync: jest.fn() };
    const mailService = {
      getFrontendUrl: jest.fn().mockReturnValue('http://localhost:3001'),
      sendVerificationEmail: jest.fn(),
    } as unknown as MailService;

    const auth = new AuthService(
      userModel as any,
      jwt as any,
      mailService,
      makeConfig({ REQUIRE_EMAIL_VERIFICATION: 'true' }),
    );

    const res = await auth.register({
      name: 'New User',
      email: 'new@example.com',
      password: 'Password123',
      consentAccepted: true,
    });

    expect(res.emailVerified).toBe(false);
    expect(mailService.sendVerificationEmail).toHaveBeenCalledTimes(1);
    const { verifyUrl } = (mailService.sendVerificationEmail as jest.Mock).mock.calls[0][0];
    const token = new URL(verifyUrl).searchParams.get('token');
    expect(token).toBeTruthy();

    const createdDoc = userModel.create.mock.calls[0][0];
    expect(createdDoc.emailVerified).toBe(false);
    expect(createdDoc.emailVerificationTokenHash).toBe(sha256(token!));
    expect(createdDoc.emailVerificationExpiresAt).toBeInstanceOf(Date);
  });

  it('verifies a valid token and rejects invalid/expired tokens', async () => {
    const userId = new Types.ObjectId();
    const userModel = {
      findOne: jest.fn().mockReturnValue({
        select: jest.fn().mockResolvedValue({
          _id: userId,
          status: AccountStatus.ACTIVE,
          role: Role.USER,
        }),
      }),
      updateOne: jest.fn().mockResolvedValue({ modifiedCount: 1 }),
    };

    const auth = new AuthService(userModel as any, {} as any);
    const res = await auth.verifyEmail('raw-token-123');

    expect(res.verified).toBe(true);
    expect(userModel.findOne).toHaveBeenCalledWith(
      expect.objectContaining({
        emailVerificationTokenHash: sha256('raw-token-123'),
      }),
    );
    expect(userModel.updateOne).toHaveBeenCalledWith(
      { _id: userId },
      { $set: { emailVerified: true } },
    );

    // Opening the same link again (until it expires) reports success, not an error
    userModel.findOne.mockReturnValue({
      select: jest.fn().mockResolvedValue({
        _id: userId,
        status: AccountStatus.ACTIVE,
        role: Role.USER,
        emailVerified: true,
      }),
    });
    userModel.updateOne.mockClear();
    const again = await auth.verifyEmail('raw-token-123');
    expect(again).toMatchObject({ verified: true, alreadyVerified: true });
    expect(userModel.updateOne).not.toHaveBeenCalled();

    userModel.findOne.mockReturnValue({
      select: jest.fn().mockResolvedValue(null),
    });
    await expect(auth.verifyEmail('bad-token')).rejects.toBeInstanceOf(BadRequestException);
    await expect(auth.verifyEmail('')).rejects.toBeInstanceOf(BadRequestException);
  });

  it('allows bookings when flag is off or user has no emailVerified field, blocks when flag is on and emailVerified is false', async () => {
    const makeUserModel = (doc: any) => ({
      findById: jest.fn().mockReturnValue({
        select: jest.fn().mockReturnValue({
          lean: jest.fn().mockReturnValue({
            exec: jest.fn().mockResolvedValue(doc),
          }),
        }),
      }),
    });

    // Flag off: even emailVerified: false passes without hitting DB
    const unverifiedModel = makeUserModel({ emailVerified: false });
    await expect(
      assertEmailVerified(unverifiedModel as any, 'u1', makeConfig({ REQUIRE_EMAIL_VERIFICATION: 'false' })),
    ).resolves.toBeUndefined();
    expect(unverifiedModel.findById).not.toHaveBeenCalled();

    // Flag on + existing user with missing field -> allowed
    const legacyModel = makeUserModel({});
    await expect(
      assertEmailVerified(legacyModel as any, 'u2', makeConfig({ REQUIRE_EMAIL_VERIFICATION: 'true' })),
    ).resolves.toBeUndefined();

    // Flag on + unverified user -> ForbiddenException
    await expect(
      assertEmailVerified(unverifiedModel as any, 'u1', makeConfig({ REQUIRE_EMAIL_VERIFICATION: 'true' })),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('resends verification email for an unverified user and short-circuits for verified users', async () => {
    const userId = new Types.ObjectId();
    const userModel = {
      findById: jest.fn().mockResolvedValue({
        _id: userId,
        name: 'Unverified',
        email: 'unverified@example.com',
        status: AccountStatus.ACTIVE,
        emailVerified: false,
      }),
      updateOne: jest.fn().mockResolvedValue({ modifiedCount: 1 }),
    };
    const mailService = {
      getFrontendUrl: jest.fn().mockReturnValue('http://localhost:3001'),
      sendVerificationEmail: jest.fn(),
    } as unknown as MailService;

    const auth = new AuthService(userModel as any, {} as any, mailService);
    const res = await auth.resendVerification(userId.toHexString());
    expect(res.sent).toBe(true);
    expect(mailService.sendVerificationEmail).toHaveBeenCalledTimes(1);

    userModel.findById.mockResolvedValue({
      _id: userId,
      name: 'Legacy Verified',
      email: 'legacy@example.com',
      status: AccountStatus.ACTIVE,
    });
    const resAlready = await auth.resendVerification(userId.toHexString());
    expect(resAlready.alreadyVerified).toBe(true);
    expect(mailService.sendVerificationEmail).toHaveBeenCalledTimes(1);
  });
});
