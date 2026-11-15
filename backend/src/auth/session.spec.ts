import { INestApplication, ValidationPipe } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { getModelToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import * as bcrypt from 'bcrypt';
import cookieParser from 'cookie-parser';
import { createHash } from 'crypto';
import request from 'supertest';
import { AllExceptionsFilter } from '../common/filters/all-exceptions.filter';
import { User } from '../users/schemas/user.schema';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { JwtAuthGuard } from './jwt-auth.guard';
import { RolesGuard } from './roles.guard';

const sha = (v: string) => createHash('sha256').update(v).digest('hex');

// In-memory stand-in covering the queries used by login / refresh / logout / guard
function fakeModel(store: any[]) {
  const hasToken = (u: any, m: any) =>
    u.refreshTokens.some((t: any) => t.tokenHash === m.tokenHash && t.expiresAt > m.expiresAt.$gt);
  const find = (q: any) => {
    if (q.email) return store.find((u) => u.email === q.email);
    if (q._id) return store.find((u) => u._id === q._id);
    if (q.refreshTokens?.$elemMatch) return store.find((u) => hasToken(u, q.refreshTokens.$elemMatch));
    if (q['refreshTokens.tokenHash']) return store.find((u) => u.refreshTokens.some((t: any) => t.tokenHash === q['refreshTokens.tokenHash']));
  };
  const thenable = (v: any) => { const p: any = Promise.resolve(v ?? null); p.select = async () => v ?? null; return p; };
  const apply = (u: any, upd: any, q: any) => {
    for (const [k, v] of Object.entries<any>(upd.$inc ?? {})) u[k] = (u[k] ?? 0) + v;
    for (const [k, v] of Object.entries<any>(upd.$set ?? {})) {
      if (k === 'refreshTokens.$.expiresAt') {
        const m = q.refreshTokens.$elemMatch;
        u.refreshTokens.find((t: any) => t.tokenHash === m.tokenHash).expiresAt = v;
      } else u[k] = v;
    }
    for (const k of Object.keys(upd.$unset ?? {})) delete u[k];
    if (upd.$pull?.refreshTokens) u.refreshTokens = u.refreshTokens.filter((t: any) => t.tokenHash !== upd.$pull.refreshTokens.tokenHash && !(upd.$pull.refreshTokens.expiresAt && t.expiresAt < upd.$pull.refreshTokens.expiresAt.$lt));
    if (upd.$push?.refreshTokens) { u.refreshTokens.push(...upd.$push.refreshTokens.$each); u.refreshTokens = u.refreshTokens.slice(upd.$push.refreshTokens.$slice); }
  };
  return {
    findOne: (q: any) => thenable(find(q)),
    findById: async (id: string) => store.find((u) => u._id === id) ?? null,
    findOneAndUpdate: async (q: any, upd: any) => { const u = find(q); if (u) apply(u, upd, q); return u; },
    updateOne: async (q: any, upd: any) => { const u = find(q); if (u) apply(u, upd, q); return { matchedCount: u ? 1 : 0 }; },
  };
}

describe('refresh / logout / me (ACC-06, ACC-19)', () => {
  let app: INestApplication;
  let jwt: JwtService;
  const store: any[] = [];
  const mkUser = (over = {}) => ({
    _id: 'id1', id: 'id1', name: 'Emily', email: 'emily@example.com', passwordHash: bcrypt.hashSync('Passw0rdX', 4),
    role: 'user', status: 'active', mustChangePassword: false, failedLoginAttempts: 0, refreshTokens: [], ...over,
  });
  const cookieVal = (cookies: string[], name: string) => cookies.find((c) => c.startsWith(`${name}=`))?.split(';')[0].split('=')[1];
  const send = (method: 'get' | 'post', path: string, cookies: Record<string, string> = {}) => {
    const r = request(app.getHttpServer())[method](`/api${path}`);
    const parts = Object.entries(cookies).map(([k, v]) => `${k}=${v}`);
    return parts.length ? r.set('Cookie', parts) : r;
  };
  async function loginCookies() {
    const res = await request(app.getHttpServer()).post('/api/auth/login').send({ email: 'emily@example.com', password: 'Passw0rdX' }).expect(200);
    const c = res.headers['set-cookie'] as unknown as string[];
    return { access_token: cookieVal(c, 'access_token')!, refresh_token: cookieVal(c, 'refresh_token')! };
  }

  beforeAll(async () => {
    const mod = await Test.createTestingModule({
      imports: [JwtModule.register({ secret: 's3cret', signOptions: { expiresIn: 900 } })],
      controllers: [AuthController],
      providers: [
        AuthService,
        { provide: getModelToken(User.name), useValue: fakeModel(store) },
        { provide: APP_GUARD, useClass: JwtAuthGuard },
        { provide: APP_GUARD, useClass: RolesGuard },
      ],
    }).compile();
    app = mod.createNestApplication();
    app.use(cookieParser());
    app.setGlobalPrefix('api');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    app.useGlobalFilters(new AllExceptionsFilter());
    await app.init();
    jwt = mod.get(JwtService);
  });
  afterAll(() => app.close());
  beforeEach(() => { store.length = 0; store.push(mkUser()); });

  describe('POST /auth/refresh', () => {
    it('works with only the refresh cookie (access cookie gone): new access JWT, window slides, same token', async () => {
      const { refresh_token } = await loginCookies();
      const before = store[0].refreshTokens[0].expiresAt.getTime();
      await new Promise((r) => setTimeout(r, 20));
      const res = await send('post', '/auth/refresh', { refresh_token }).expect(200);
      const c = res.headers['set-cookie'] as unknown as string[];
      expect(jwt.verify(cookieVal(c, 'access_token')!)).toMatchObject({ sub: 'id1', role: 'user' });
      expect(cookieVal(c, 'refresh_token')).toBe(refresh_token);
      for (const ck of c) { expect(ck).toMatch(/HttpOnly/i); expect(ck).toMatch(/Secure/i); }
      expect(store[0].refreshTokens).toHaveLength(1);
      expect(store[0].refreshTokens[0].tokenHash).toBe(sha(refresh_token));
      expect(store[0].refreshTokens[0].expiresAt.getTime()).toBeGreaterThan(before);
      expect(res.body.user).toMatchObject({ id: 'id1', email: 'emily@example.com' });
      expect(JSON.stringify(res.body)).not.toMatch(/token/i);
    });

    it('401 without a cookie; 401 + cookies cleared for an unknown token', async () => {
      await send('post', '/auth/refresh').expect(401);
      const res = await send('post', '/auth/refresh', { refresh_token: 'nope' }).expect(401);
      const c = (res.headers['set-cookie'] as unknown as string[]).join('|');
      expect(c).toMatch(/access_token=;/);
      expect(c).toMatch(/refresh_token=;/);
    });

    it('401 once the 30-minute window has lapsed', async () => {
      const { refresh_token } = await loginCookies();
      store[0].refreshTokens[0].expiresAt = new Date(Date.now() - 1000);
      await send('post', '/auth/refresh', { refresh_token }).expect(401);
    });

    it('suspended: 403, deactivated: 401', async () => {
      const { refresh_token } = await loginCookies();
      store[0].status = 'suspended';
      expect((await send('post', '/auth/refresh', { refresh_token }).expect(403)).body.message).toBe('Account suspended');
      store[0].status = 'deactivated';
      await send('post', '/auth/refresh', { refresh_token }).expect(401);
    });

    it('a user who must change their password can still refresh; role comes from the DB', async () => {
      const { refresh_token } = await loginCookies();
      store[0].mustChangePassword = true;
      store[0].role = 'admin';
      const res = await send('post', '/auth/refresh', { refresh_token }).expect(200);
      expect(jwt.verify(cookieVal(res.headers['set-cookie'] as unknown as string[], 'access_token')!)).toMatchObject({ role: 'admin' });
    });
  });

  describe('POST /auth/logout', () => {
    it('204, revokes the session, clears cookies; refresh then fails', async () => {
      const c = await loginCookies();
      const res = await send('post', '/auth/logout', c).expect(204);
      const set = (res.headers['set-cookie'] as unknown as string[]).join('|');
      expect(set).toMatch(/access_token=;/);
      expect(set).toMatch(/refresh_token=;/);
      expect(store[0].refreshTokens).toHaveLength(0);
      await send('post', '/auth/refresh', { refresh_token: c.refresh_token }).expect(401);
    });
    it('works without cookies and with an expired access token; other sessions survive', async () => {
      await send('post', '/auth/logout').expect(204);
      const a = await loginCookies();
      const b = await loginCookies();
      const expired = jwt.sign({ sub: 'id1', role: 'user' }, { expiresIn: -10 });
      await send('post', '/auth/logout', { access_token: expired, refresh_token: a.refresh_token }).expect(204);
      expect(store[0].refreshTokens.map((t: any) => t.tokenHash)).toEqual([sha(b.refresh_token)]);
    });
  });

  describe('GET /auth/me', () => {
    it('401 when logged out; profile when logged in', async () => {
      await send('get', '/auth/me').expect(401);
      const c = await loginCookies();
      const res = await send('get', '/auth/me', c).expect(200);
      expect(res.body.user).toMatchObject({ id: 'id1', email: 'emily@example.com', role: 'user', mustChangePassword: false });
    });
    it('reachable while mustChangePassword is set (other routes are blocked)', async () => {
      const c = await loginCookies();
      store[0].mustChangePassword = true;
      await send('get', '/auth/me', c).expect(200);
    });
  });
});
