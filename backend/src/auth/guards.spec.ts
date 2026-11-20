import { Controller, Get, INestApplication, ValidationPipe } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { getModelToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { AllExceptionsFilter } from '../common/filters/all-exceptions.filter';
import { ProviderType, Role } from '../common/enums';
import { User } from '../users/schemas/user.schema';
import type { AuthUser } from './auth-user.interface';
import { AllowPasswordChange, CurrentUser, Public, Roles } from './decorators';
import { JwtAuthGuard } from './jwt-auth.guard';
import { assertModeratorOf, assertOwnerOrAdmin } from './ownership';
import { RolesGuard } from './roles.guard';

@Controller('t')
class TestController {
  @Get('private') priv(@CurrentUser() u: AuthUser) { return { id: u.id, role: u.role }; }
  @Public() @Get('public') pub(@CurrentUser() u?: AuthUser) { return { id: u?.id ?? null }; }
  @Roles(Role.ADMIN) @Get('admin') admin() { return { ok: true }; }
  @Roles(Role.HOTEL_MODERATOR, Role.AIRLINE_MODERATOR) @Get('mods') mods() { return { ok: true }; }
  @Public() @Roles(Role.ADMIN) @Get('public-admin') pa() { return { ok: true }; }
  @AllowPasswordChange() @Get('change-pw') cp(@CurrentUser('email') e: string) { return { e }; }
}

describe('global guards (ACC-19, ACC-11)', () => {
  let app: INestApplication;
  let jwt: JwtService;
  const users: Record<string, any> = {};
  const mk = (id: string, over = {}) => (users[id] = {
    id, name: id, email: `${id}@x.com`, role: Role.USER, status: 'active', mustChangePassword: false, ...over,
  });
  const fakeModel = { findById: async (id: string) => { if (id === 'BAD') throw new Error('CastError'); return users[id] ?? null; } };
  const tok = (sub: string, opts: any = {}) => jwt.sign({ sub, role: 'user' }, opts);
  const get = (path: string, token?: string) => {
    const r = request(app.getHttpServer()).get(`/api/t/${path}`);
    return token ? r.set('Cookie', [`access_token=${token}`]) : r;
  };

  beforeAll(async () => {
    const mod = await Test.createTestingModule({
      imports: [JwtModule.register({ secret: 's3cret', signOptions: { expiresIn: 900 } })],
      controllers: [TestController],
      providers: [
        { provide: getModelToken(User.name), useValue: fakeModel },
        { provide: APP_GUARD, useClass: JwtAuthGuard },
        { provide: APP_GUARD, useClass: RolesGuard },
      ],
    }).compile();
    app = mod.createNestApplication();
    app.use(cookieParser());
    app.setGlobalPrefix('api');
    app.useGlobalPipes(new ValidationPipe());
    app.useGlobalFilters(new AllExceptionsFilter());
    await app.init();
    jwt = mod.get(JwtService);
  });
  afterAll(() => app.close());
  beforeEach(() => {
    for (const k of Object.keys(users)) delete users[k];
    mk('u1'); mk('admin1', { role: Role.ADMIN });
  });

  describe('authentication', () => {
    it('401 without a cookie on a protected route (default is protected)', async () => {
      expect((await get('private').expect(401)).body.message).toBe('Authentication required');
    });
    it('valid cookie: user attached via @CurrentUser', async () => {
      expect((await get('private', tok('u1')).expect(200)).body).toEqual({ id: 'u1', role: 'user' });
    });
    it('401 for tampered, expired and unknown-user tokens', async () => {
      await get('private', tok('u1') + 'x').expect(401);
      await get('private', tok('u1', { expiresIn: -10 })).expect(401);
      await get('private', tok('ghost')).expect(401);
      await get('private', tok('BAD')).expect(401);
    });
    it('deactivated user: 401', async () => {
      mk('d1', { status: 'deactivated' });
      await get('private', tok('d1')).expect(401);
    });
    it('suspended user: 403, effective immediately', async () => {
      mk('s1', { status: 'suspended' });
      expect((await get('private', tok('s1')).expect(403)).body.message).toBe('Account suspended');
    });
    it('uses the DB role, not the role in the token', async () => {
      const t = jwt.sign({ sub: 'u1', role: 'admin' });
      await get('admin', t).expect(403);
    });
  });

  describe('@Public()', () => {
    it('guest passes, no user', async () => {
      expect((await get('public').expect(200)).body).toEqual({ id: null });
    });
    it('still attaches the user when a valid cookie is present', async () => {
      expect((await get('public', tok('u1')).expect(200)).body).toEqual({ id: 'u1' });
    });
    it('garbage / expired / suspended / deactivated cookies = guest, not an error', async () => {
      mk('s1', { status: 'suspended' }); mk('d1', { status: 'deactivated' });
      for (const t of ['junk', tok('u1', { expiresIn: -10 }), tok('s1'), tok('d1'), tok('ghost')]) {
        expect((await get('public', t).expect(200)).body).toEqual({ id: null });
      }
    });
  });

  describe('@Roles()', () => {
    it('403 wrong role, 200 right role', async () => {
      expect((await get('admin', tok('u1')).expect(403)).body.message).toBe('Insufficient permissions');
      await get('admin', tok('admin1')).expect(200);
    });
    it('any of several roles', async () => {
      mk('hm', { role: Role.HOTEL_MODERATOR });
      await get('mods', tok('hm')).expect(200);
      await get('mods', tok('admin1')).expect(403);
    });
    it('401 when @Roles is combined with @Public and nobody is logged in', async () => {
      await get('public-admin').expect(401);
      await get('public-admin', tok('admin1')).expect(200);
    });
  });

  describe('mustChangePassword', () => {
    it('blocks normal routes, allows @AllowPasswordChange and public routes', async () => {
      mk('m1', { mustChangePassword: true });
      expect((await get('private', tok('m1')).expect(403)).body.message).toBe('Password change required');
      expect((await get('change-pw', tok('m1')).expect(200)).body).toEqual({ e: 'm1@x.com' });
      await get('public', tok('m1')).expect(200);
    });
  });

  describe('ownership helpers', () => {
    const user = (over: Partial<AuthUser> = {}): AuthUser => ({
      id: 'u1', name: 'n', email: 'e', role: Role.USER, mustChangePassword: false, ...over,
    });
    it('assertOwnerOrAdmin', () => {
      expect(() => assertOwnerOrAdmin(user(), 'u1')).not.toThrow();
      expect(() => assertOwnerOrAdmin(user(), { toString: () => 'u1' })).not.toThrow(); // ObjectId-like
      expect(() => assertOwnerOrAdmin(user({ role: Role.ADMIN, id: 'a' }), 'u1')).not.toThrow();
      expect(() => assertOwnerOrAdmin(user(), 'u2')).toThrow('Access denied');
      expect(() => assertOwnerOrAdmin(user(), 'u2', { asNotFound: true })).toThrow('Not found');
      expect(() => assertOwnerOrAdmin(user(), undefined)).toThrow();
    });
    it('assertModeratorOf', () => {
      const hm = user({ role: Role.HOTEL_MODERATOR, providerType: ProviderType.HOTEL, providerId: 'h1' });
      expect(() => assertModeratorOf(hm, ProviderType.HOTEL, 'h1')).not.toThrow();
      expect(() => assertModeratorOf(hm, ProviderType.HOTEL, 'h2')).toThrow();           // other hotel
      expect(() => assertModeratorOf(hm, ProviderType.AIRLINE, 'h1')).toThrow();         // wrong type
      expect(() => assertModeratorOf(user(), ProviderType.HOTEL, 'h1')).toThrow();       // plain user
      const admin = user({ role: Role.ADMIN });
      expect(() => assertModeratorOf(admin, ProviderType.HOTEL, 'h1')).toThrow();        // strict by default
      expect(() => assertModeratorOf(admin, ProviderType.HOTEL, 'h1', { allowAdmin: true })).not.toThrow();
      const sneaky = user({ role: Role.AIRLINE_MODERATOR, providerType: ProviderType.HOTEL, providerId: 'h1' });
      expect(() => assertModeratorOf(sneaky, ProviderType.HOTEL, 'h1')).toThrow();       // role/type mismatch
    });
  });
});
