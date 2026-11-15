import { INestApplication, ValidationPipe } from '@nestjs/common';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { getModelToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import * as bcrypt from 'bcrypt';
import { createHash } from 'crypto';
import request from 'supertest';
import { AllExceptionsFilter } from '../common/filters/all-exceptions.filter';
import { User } from '../users/schemas/user.schema';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';

// Minimal in-memory stand-in for the Mongoose model
function fakeModel(store: any[]) {
  const match = (q: any) => store.find((u) => (q.email ? u.email === q.email : u._id === q._id));
  const apply = (u: any, upd: any) => {
    for (const [k, v] of Object.entries<any>(upd.$inc ?? {})) u[k] = (u[k] ?? 0) + v;
    Object.assign(u, upd.$set ?? {});
    for (const k of Object.keys(upd.$unset ?? {})) delete u[k];
    if (upd.$pull?.refreshTokens)
      u.refreshTokens = u.refreshTokens.filter((t: any) => !(t.expiresAt < upd.$pull.refreshTokens.expiresAt.$lt));
    if (upd.$push?.refreshTokens) {
      u.refreshTokens.push(...upd.$push.refreshTokens.$each);
      u.refreshTokens = u.refreshTokens.slice(upd.$push.refreshTokens.$slice);
    }
  };
  return {
    findOne: (q: any) => ({ select: async () => match(q) ?? null }),
    findOneAndUpdate: async (q: any, upd: any) => { const u = match(q); if (u) apply(u, upd); return u; },
    updateOne: async (q: any, upd: any) => { const u = match(q); if (u) apply(u, upd); },
  };
}

describe('POST /api/auth/login (ACC-04, ACC-05)', () => {
  let app: INestApplication;
  let jwt: JwtService;
  const store: any[] = [];
  const base = (over = {}) => ({
    _id: 'id1', id: 'id1', name: 'Emily', email: 'emily@example.com',
    passwordHash: bcrypt.hashSync('Passw0rdX', 4), role: 'user', status: 'active',
    mustChangePassword: false, failedLoginAttempts: 0, refreshTokens: [], ...over,
  });
  const login = (body: any) => request(app.getHttpServer()).post('/api/auth/login').send(body);
  const ok = { email: 'Emily@Example.com ', password: 'Passw0rdX' };
  const bad = { email: 'emily@example.com', password: 'wrongpass1' };

  beforeAll(async () => {
    const mod = await Test.createTestingModule({
      imports: [JwtModule.register({ secret: 's3cret', signOptions: { expiresIn: 900 } })],
      controllers: [AuthController],
      providers: [AuthService, { provide: getModelToken(User.name), useValue: fakeModel(store) }],
    }).compile();
    app = mod.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    app.useGlobalFilters(new AllExceptionsFilter());
    await app.init();
    jwt = mod.get(JwtService);
  });
  afterAll(() => app.close());
  beforeEach(() => { store.length = 0; store.push(base()); });

  it('logs in: cookies are httpOnly/Secure/SameSite, no tokens in body, refresh stored hashed', async () => {
    const res = await login(ok).expect(200);
    expect(res.body.user).toMatchObject({ email: 'emily@example.com', role: 'user', mustChangePassword: false });
    expect(JSON.stringify(res.body)).not.toMatch(/token|passwordHash/i);
    const cookies: string[] = res.headers['set-cookie'] as any;
    const access = cookies.find((c) => c.startsWith('access_token='))!;
    const refresh = cookies.find((c) => c.startsWith('refresh_token='))!;
    for (const c of [access, refresh]) {
      expect(c).toMatch(/HttpOnly/i);
      expect(c).toMatch(/Secure/i);
      expect(c).toMatch(/SameSite=Lax/i);
    }
    expect(access).toMatch(/Path=\//);
    expect(refresh).toMatch(/Path=\/api\/auth/);
    const payload = jwt.verify(access.split(';')[0].split('=')[1]);
    expect(payload).toMatchObject({ sub: 'id1', role: 'user' });
    const rawRefresh = refresh.split(';')[0].split('=')[1];
    expect(store[0].refreshTokens).toHaveLength(1);
    expect(store[0].refreshTokens[0].tokenHash).toBe(createHash('sha256').update(rawRefresh).digest('hex'));
    expect(store[0].refreshTokens[0].tokenHash).not.toBe(rawRefresh);
  });

  it('same generic 401 for wrong password and unknown email', async () => {
    const a = await login(bad).expect(401);
    const b = await login({ email: 'nobody@x.com', password: 'Passw0rdX' }).expect(401);
    expect(a.body.message).toBe('Invalid email or password');
    expect(b.body.message).toBe('Invalid email or password');
  });

  it('deactivated account gets the generic 401', async () => {
    store[0].status = 'deactivated';
    await login(ok).expect(401);
  });

  it('suspended: 403 only with the right password, generic 401 otherwise', async () => {
    store[0].status = 'suspended';
    expect((await login(ok).expect(403)).body.message).toBe('Account suspended');
    await login(bad).expect(401);
  });

  it('locks on the 5th failure, stays locked even with the right password', async () => {
    for (let i = 0; i < 4; i++) await login(bad).expect(401);
    const fifth = await login(bad).expect(429);
    expect(fifth.body.message).toMatch(/locked/i);
    expect(store[0].lockUntil.getTime()).toBeGreaterThan(Date.now() + 14 * 60_000);
    await login(ok).expect(429);
    expect(store[0].refreshTokens).toHaveLength(0);
  });

  it('lock expires after 15 min and login works again', async () => {
    for (let i = 0; i < 5; i++) await login(bad);
    store[0].lockUntil = new Date(Date.now() - 1000);
    await login(ok).expect(200);
    expect(store[0].lockUntil).toBeUndefined();
  });

  it('successful login resets the failure counter', async () => {
    for (let i = 0; i < 4; i++) await login(bad).expect(401);
    await login(ok).expect(200);
    expect(store[0].failedLoginAttempts).toBe(0);
    for (let i = 0; i < 4; i++) await login(bad).expect(401);
  });

  it('caps stored sessions at 5 and prunes expired ones', async () => {
    store[0].refreshTokens = [{ tokenHash: 'old', expiresAt: new Date(Date.now() - 1000) }];
    for (let i = 0; i < 7; i++) await login(ok).expect(200);
    expect(store[0].refreshTokens).toHaveLength(5);
    expect(store[0].refreshTokens.find((t: any) => t.tokenHash === 'old')).toBeUndefined();
  });

  it.each([
    ['bad email format', { email: 'nope', password: 'x' }],
    ['missing password', { email: 'a@b.com' }],
    ['extra field', { email: 'a@b.com', password: 'x', role: 'admin' }],
  ])('400: %s', async (_n, body) => { await login(body).expect(400); });
});
