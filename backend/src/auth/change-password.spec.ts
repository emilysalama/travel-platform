import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { createHash } from 'crypto';
import { AccountStatus } from '../common/enums';
import { AuthService } from './auth.service';

const sha = (v: string) => createHash('sha256').update(v).digest('hex');
const future = () => new Date(Date.now() + 10 * 60_000);

describe('AuthService.changePassword (ACC-08)', () => {
  let user: any;
  let model: any;
  let service: AuthService;

  beforeEach(() => {
    user = {
      _id: 'u1',
      status: AccountStatus.ACTIVE,
      passwordHash: bcrypt.hashSync('OldPass123', 4),
      refreshTokens: [
        { tokenHash: sha('mine'), expiresAt: future() },
        { tokenHash: sha('other'), expiresAt: future() },
      ],
    };
    model = {
      findById: jest.fn(() => ({ select: jest.fn().mockResolvedValue(user) })),
      updateOne: jest.fn().mockResolvedValue({}),
    };
    service = new AuthService(model, {} as any);
  });

  const dto = (currentPassword: string, newPassword: string) => ({ currentPassword, newPassword });

  it('rejects a wrong current password with a field error and changes nothing', async () => {
    const err: any = await service.changePassword('u1', dto('Nope12345', 'NewPass123'), 'mine').catch((e) => e);
    expect(err).toBeInstanceOf(BadRequestException);
    expect(err.getResponse().errors[0].field).toBe('currentPassword');
    expect(model.updateOne).not.toHaveBeenCalled();
  });

  it('rejects a new password equal to the current one', async () => {
    const err: any = await service.changePassword('u1', dto('OldPass123', 'OldPass123'), 'mine').catch((e) => e);
    expect(err).toBeInstanceOf(BadRequestException);
    expect(err.getResponse().errors[0].field).toBe('newPassword');
    expect(model.updateOne).not.toHaveBeenCalled();
  });

  it('rejects a missing or deactivated user', async () => {
    user.status = AccountStatus.DEACTIVATED;
    await expect(service.changePassword('u1', dto('OldPass123', 'NewPass123'), 'mine')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('sets the new hash, clears mustChangePassword and keeps only this session', async () => {
    await service.changePassword('u1', dto('OldPass123', 'NewPass123'), 'mine');
    const [filter, update] = model.updateOne.mock.calls[0];
    expect(filter).toEqual({ _id: 'u1' });
    expect(update.$set.mustChangePassword).toBe(false);
    expect(await bcrypt.compare('NewPass123', update.$set.passwordHash)).toBe(true);
    expect(update.$set.refreshTokens).toHaveLength(1);
    expect(update.$set.refreshTokens[0].tokenHash).toBe(sha('mine'));
  });

  it('revokes every session when the request has no valid refresh cookie', async () => {
    await service.changePassword('u1', dto('OldPass123', 'NewPass123'), undefined);
    expect(model.updateOne.mock.calls[0][1].$set.refreshTokens).toEqual([]);
  });
});
