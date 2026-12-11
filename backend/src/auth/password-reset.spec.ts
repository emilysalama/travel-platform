import { BadRequestException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { createHash } from 'crypto';
import { Types } from 'mongoose';
import { AccountStatus } from '../common/enums';
import { MailService } from '../mail/mail.service';
import { AuthController } from './auth.controller';
import {
  AuthService,
  FORGOT_PASSWORD_MESSAGE,
  PASSWORD_RESET_TTL_MS,
} from './auth.service';

const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');

function setup(found: Record<string, unknown> | null) {
  const userModel = {
    findOne: jest.fn().mockResolvedValue(found),
    updateOne: jest.fn().mockResolvedValue({ matchedCount: 1 }),
    findOneAndUpdate: jest.fn(),
  };
  const mailService = {
    getFrontendUrl: jest.fn().mockReturnValue('http://localhost:3001'),
    sendPasswordResetEmail: jest.fn(),
  } as unknown as MailService;
  const auth = new AuthService(userModel as any, { signAsync: jest.fn() } as any, mailService);
  return { auth, userModel, mailService };
}

const activeUser = () => ({
  _id: new Types.ObjectId(),
  name: 'Reset User',
  email: 'reset@example.com',
  status: AccountStatus.ACTIVE,
});

const sentToken = (mailService: MailService, call = 0) => {
  const { resetUrl } = (mailService.sendPasswordResetEmail as jest.Mock).mock.calls[call][0];
  const url = new URL(resetUrl);
  expect(url.pathname).toBe('/reset-password');
  return url.searchParams.get('token')!;
};

describe('Forgot password (ACC-07)', () => {
  it('emails a 30-minute link and stores only the token hash', async () => {
    const user = activeUser();
    const { auth, userModel, mailService } = setup(user);

    const before = Date.now();
    const res = await auth.forgotPassword({ email: '  Reset@Example.com ' });

    expect(res).toEqual({ message: FORGOT_PASSWORD_MESSAGE });
    expect(userModel.findOne).toHaveBeenCalledWith({ email: 'reset@example.com' });
    const token = sentToken(mailService);
    expect(token).toBeTruthy();

    const [filter, update] = userModel.updateOne.mock.calls[0];
    expect(filter).toEqual({ _id: user._id });
    expect(update.$set.passwordResetTokenHash).toBe(sha256(token));
    expect(update.$set.passwordResetTokenHash).not.toContain(token);
    const expiresIn = update.$set.passwordResetExpiresAt.getTime() - before;
    expect(expiresIn).toBeGreaterThanOrEqual(PASSWORD_RESET_TTL_MS);
    expect(expiresIn).toBeLessThan(PASSWORD_RESET_TTL_MS + 5_000);
    expect(PASSWORD_RESET_TTL_MS).toBe(30 * 60 * 1000);
  });

  it('gives the same response for an unknown email and sends nothing', async () => {
    const { auth, userModel, mailService } = setup(null);
    const res = await auth.forgotPassword({ email: 'nobody@example.com' });
    expect(res).toEqual({ message: FORGOT_PASSWORD_MESSAGE });
    expect(userModel.updateOne).not.toHaveBeenCalled();
    expect(mailService.sendPasswordResetEmail).not.toHaveBeenCalled();
  });

  it('sends nothing for a deactivated account', async () => {
    const { auth, userModel, mailService } = setup({ ...activeUser(), status: AccountStatus.DEACTIVATED });
    const res = await auth.forgotPassword({ email: 'reset@example.com' });
    expect(res).toEqual({ message: FORGOT_PASSWORD_MESSAGE });
    expect(userModel.updateOne).not.toHaveBeenCalled();
    expect(mailService.sendPasswordResetEmail).not.toHaveBeenCalled();
  });

  it('a newer request replaces the stored hash (older links stop working)', async () => {
    const { auth, userModel, mailService } = setup(activeUser());
    await auth.forgotPassword({ email: 'reset@example.com' });
    await auth.forgotPassword({ email: 'reset@example.com' });
    const first = sentToken(mailService, 0);
    const second = sentToken(mailService, 1);
    expect(first).not.toBe(second);
    expect(userModel.updateOne.mock.calls[1][1].$set.passwordResetTokenHash).toBe(sha256(second));
  });

  it('still answers normally when sending the email throws', async () => {
    const { auth, mailService } = setup(activeUser());
    (mailService.sendPasswordResetEmail as jest.Mock).mockImplementation(() => {
      throw new Error('smtp down');
    });
    await expect(auth.forgotPassword({ email: 'reset@example.com' })).resolves.toEqual({
      message: FORGOT_PASSWORD_MESSAGE,
    });
  });
});

describe('Reset password (ACC-07)', () => {
  it('sets the new password in one atomic, single-use update and logs out every session', async () => {
    const { auth, userModel } = setup(null);
    userModel.findOneAndUpdate.mockResolvedValue(activeUser());

    await auth.resetPassword({ token: ' raw-token ', newPassword: 'NewPassw0rd' });

    const [filter, update] = userModel.findOneAndUpdate.mock.calls[0];
    expect(filter.passwordResetTokenHash).toBe(sha256('raw-token'));
    expect(filter.passwordResetExpiresAt.$gt).toBeInstanceOf(Date);
    expect(filter.status).toEqual({ $ne: AccountStatus.DEACTIVATED });
    expect(await bcrypt.compare('NewPassw0rd', update.$set.passwordHash)).toBe(true);
    expect(update.$set).toMatchObject({
      mustChangePassword: false,
      failedLoginAttempts: 0,
      refreshTokens: [],
    });
    expect(update.$unset).toEqual({
      passwordResetTokenHash: '',
      passwordResetExpiresAt: '',
      lockUntil: '',
    });
  });

  it('rejects an invalid, expired or already used token with 400', async () => {
    const { auth, userModel } = setup(null);
    userModel.findOneAndUpdate.mockResolvedValue(null);
    await expect(
      auth.resetPassword({ token: 'used-token', newPassword: 'NewPassw0rd' }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects a blank token without touching the database', async () => {
    const { auth, userModel } = setup(null);
    await expect(
      auth.resetPassword({ token: '   ', newPassword: 'NewPassw0rd' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(userModel.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it('controller clears this browser\'s auth cookies after a reset', async () => {
    const authService = { resetPassword: jest.fn().mockResolvedValue(undefined) };
    const controller = new AuthController(authService as any);
    const res = { clearCookie: jest.fn() };
    await controller.resetPassword({ token: 't', newPassword: 'NewPassw0rd' }, res as any);
    expect(authService.resetPassword).toHaveBeenCalled();
    expect(res.clearCookie).toHaveBeenCalled();
  });
});
