import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  ValidationPipe,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { ROLES_KEY } from '../auth/decorators';
import { PASSWORD_REGEX } from '../common/constants';
import { AccountStatus, Role } from '../common/enums';
import { AdminAccountsController } from './admin-accounts.controller';
import { AdminAccountsService, generateTemporaryPassword } from './admin-accounts.service';
import { ListAccountsQueryDto } from './dto/list-accounts-query.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';

const ID = '507f1f77bcf86cd799439011';
const pipe = () => new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true });
const validate = (cls: any, type: 'body' | 'query', value: object) =>
  pipe().transform(value, { type, metatype: cls });

describe('AdminAccountsController', () => {
  it('is admin-only at class level', () => {
    expect(Reflect.getMetadata(ROLES_KEY, AdminAccountsController)).toEqual([Role.ADMIN]);
  });
});

describe('ListAccountsQueryDto', () => {
  it('defaults page to 1 and accepts filters', async () => {
    const q: any = await validate(ListAccountsQueryDto, 'query', { search: ' sara ', role: 'user', status: 'active' });
    expect(q.page).toBe(1);
    expect(q.search).toBe('sara');
  });
  it.each([[{ role: 'god' }], [{ status: 'banned' }], [{ page: '0' }], [{ page: 'x' }]])(
    'rejects %j',
    async (q) => {
      await expect(validate(ListAccountsQueryDto, 'query', q)).rejects.toBeInstanceOf(BadRequestException);
    },
  );
});

describe('ResetPasswordDto', () => {
  it('accepts no body and a valid password; rejects weak ones', async () => {
    await expect(validate(ResetPasswordDto, 'body', {})).resolves.toBeDefined();
    await expect(validate(ResetPasswordDto, 'body', { temporaryPassword: 'Temp1234Pass' })).resolves.toBeDefined();
    await expect(validate(ResetPasswordDto, 'body', { temporaryPassword: 'short1' })).rejects.toBeInstanceOf(BadRequestException);
    await expect(validate(ResetPasswordDto, 'body', { temporaryPassword: 'onlyletters' })).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('generateTemporaryPassword', () => {
  it('always satisfies the password rules and is not constant', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 300; i++) {
      const p = generateTemporaryPassword();
      expect(PASSWORD_REGEX.test(p)).toBe(true);
      expect(p).toHaveLength(12);
      seen.add(p);
    }
    expect(seen.size).toBe(300);
  });
});

describe('AdminAccountsService', () => {
  let model: any;
  let service: AdminAccountsService;

  const chain = (data: any[], total: number) => {
    const q: any = {
      select: jest.fn().mockReturnThis(),
      sort: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      limit: jest.fn().mockReturnThis(),
      lean: jest.fn().mockReturnThis(),
      exec: jest.fn().mockResolvedValue(data),
    };
    model.find = jest.fn(() => q);
    model.countDocuments = jest.fn(() => ({ exec: jest.fn().mockResolvedValue(total) }));
    return q;
  };

  beforeEach(() => {
    model = {
      findOneAndUpdate: jest.fn(),
      findById: jest.fn(),
      updateOne: jest.fn(),
    };
    service = new AdminAccountsService(model);
  });

  describe('listAccounts (ACC-14)', () => {
    it('builds the filter, escapes the search text, paginates and maps ids', async () => {
      const q = chain([{ _id: ID, name: 'Sara', email: 's@x.com', role: 'user', status: 'active', createdAt: new Date() }], 11);
      const res: any = await service.listAccounts({ page: 2, search: 'a.b+', role: Role.USER, status: AccountStatus.ACTIVE });

      const filter = model.find.mock.calls[0][0];
      expect(filter.role).toBe('user');
      expect(filter.status).toBe('active');
      expect(filter.$or[0].name.source).toBe('a\\.b\\+');
      expect(filter.$or[0].name.flags).toBe('i');
      expect(q.skip).toHaveBeenCalledWith(10);
      expect(q.limit).toHaveBeenCalledWith(10);
      expect(res.meta).toEqual({ page: 2, limit: 10, total: 11, totalPages: 2 });
      expect(res.data[0].id).toBe(ID);
      expect(res.data[0]).not.toHaveProperty('_id');
      expect(res.data[0]).not.toHaveProperty('passwordHash');
    });

    it('applies no filter when none given', async () => {
      chain([], 0);
      await service.listAccounts({ page: 1 });
      expect(model.find.mock.calls[0][0]).toEqual({});
    });
  });

  describe('suspend / reactivate (ACC-15, ACC-16)', () => {
    it('suspends an active non-admin and revokes sessions', async () => {
      model.findOneAndUpdate.mockResolvedValue({ id: ID, name: 'S', email: 's@x.com', role: 'user', status: 'suspended' });
      const res: any = await service.suspend(ID);
      const [filter, update] = model.findOneAndUpdate.mock.calls[0];
      expect(filter).toEqual({ _id: ID, role: { $ne: Role.ADMIN }, status: AccountStatus.ACTIVE });
      expect(update).toEqual({ $set: { status: AccountStatus.SUSPENDED, refreshTokens: [] } });
      expect(res.status).toBe('suspended');
    });

    it('reactivates only suspended accounts', async () => {
      model.findOneAndUpdate.mockResolvedValue({ id: ID, status: 'active' });
      await service.reactivate(ID);
      expect(model.findOneAndUpdate.mock.calls[0][0].status).toBe(AccountStatus.SUSPENDED);
      expect(model.findOneAndUpdate.mock.calls[0][1].$set.status).toBe(AccountStatus.ACTIVE);
    });

    it('rejects an invalid id with 400', async () => {
      await expect(service.suspend('nope')).rejects.toBeInstanceOf(BadRequestException);
      expect(model.findOneAndUpdate).not.toHaveBeenCalled();
    });

    it.each([
      ['missing', null, NotFoundException],
      ['an admin', { role: Role.ADMIN, status: 'active' }, ForbiddenException],
      ['deactivated', { role: 'user', status: 'deactivated' }, ConflictException],
      ['already suspended', { role: 'user', status: 'suspended' }, ConflictException],
    ])('explains why nothing changed: %s', async (_n, current, errType) => {
      model.findOneAndUpdate.mockResolvedValue(null);
      model.findById.mockResolvedValue(current);
      await expect(service.suspend(ID)).rejects.toBeInstanceOf(errType as any);
    });

    it('says "already active" when reactivating an active account', async () => {
      model.findOneAndUpdate.mockResolvedValue(null);
      model.findById.mockResolvedValue({ role: 'user', status: 'active' });
      await expect(service.reactivate(ID)).rejects.toThrow('Account is already active');
    });
  });

  describe('resetPassword (ACC-07a)', () => {
    beforeEach(() => model.updateOne.mockResolvedValue({ matchedCount: 1 }));

    it('uses the admin-chosen password, forces a change, revokes sessions, unlocks, and does not echo it', async () => {
      const res: any = await service.resetPassword(ID, { temporaryPassword: 'Temp1234Pass' });
      const [filter, update] = model.updateOne.mock.calls[0];
      expect(filter).toEqual({ _id: ID, role: { $ne: Role.ADMIN }, status: { $ne: AccountStatus.DEACTIVATED } });
      expect(await bcrypt.compare('Temp1234Pass', update.$set.passwordHash)).toBe(true);
      expect(update.$set.mustChangePassword).toBe(true);
      expect(update.$set.refreshTokens).toEqual([]);
      expect(update.$set.failedLoginAttempts).toBe(0);
      expect(update.$unset).toEqual({ lockUntil: '' });
      expect(res).toEqual({ id: ID, mustChangePassword: true });
    });

    it('generates a valid temporary password when none is given and returns it once', async () => {
      const res: any = await service.resetPassword(ID, {});
      expect(PASSWORD_REGEX.test(res.temporaryPassword)).toBe(true);
      const hash = model.updateOne.mock.calls[0][1].$set.passwordHash;
      expect(await bcrypt.compare(res.temporaryPassword, hash)).toBe(true);
    });

    it.each([
      ['missing', null, NotFoundException],
      ['an admin', { role: Role.ADMIN }, ForbiddenException],
      ['deactivated', { role: 'user', status: 'deactivated' }, ConflictException],
    ])('refuses when the target is %s', async (_n, current, errType) => {
      model.updateOne.mockResolvedValue({ matchedCount: 0 });
      model.findById.mockResolvedValue(current);
      await expect(service.resetPassword(ID, {})).rejects.toBeInstanceOf(errType as any);
    });

    it('rejects an invalid id before touching the DB', async () => {
      await expect(service.resetPassword('nope', {})).rejects.toBeInstanceOf(BadRequestException);
      expect(model.updateOne).not.toHaveBeenCalled();
    });
  });
});
