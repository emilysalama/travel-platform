import { INestApplication, ValidationPipe } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import * as bcrypt from 'bcrypt';
import request from 'supertest';
import { AllExceptionsFilter } from '../common/filters/all-exceptions.filter';
import { User } from '../users/schemas/user.schema';
import { JwtService } from '@nestjs/jwt';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';

describe('POST /api/auth/register (ACC-01)', () => {
  let app: INestApplication;
  const store: any[] = [];
  const model = {
    exists: jest.fn(async ({ email }) => (store.find((u) => u.email === email) ? { _id: 1 } : null)),
    create: jest.fn(async (doc) => {
      if (store.find((u) => u.email === doc.email)) throw { code: 11000, keyPattern: { email: 1 } };
      const u = { ...doc, id: 'abc123', createdAt: new Date() };
      store.push(u);
      return u;
    }),
  };
  const good = { name: '  Emily  ', email: ' Emily@Example.COM ', password: 'Passw0rdX', consentAccepted: true };

  beforeAll(async () => {
    const mod = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [AuthService, { provide: JwtService, useValue: {} }, { provide: getModelToken(User.name), useValue: model }],
    }).compile();
    app = mod.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    app.useGlobalFilters(new AllExceptionsFilter());
    await app.init();
  });
  afterAll(() => app.close());

  it('registers, normalises, hashes, never leaks the hash', async () => {
    const res = await request(app.getHttpServer()).post('/api/auth/register').send(good).expect(201);
    expect(res.body).toMatchObject({ name: 'Emily', email: 'emily@example.com', role: 'user', status: 'active' });
    expect(res.body.passwordHash).toBeUndefined();
    expect(store[0].passwordHash).not.toBe('Passw0rdX');
    expect(await bcrypt.compare('Passw0rdX', store[0].passwordHash)).toBe(true);
    expect(store[0].consentAcceptedAt).toBeInstanceOf(Date);
  });

  it('409 on duplicate email (case-insensitive) with field error', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({ ...good, email: 'EMILY@example.com' })
      .expect(409);
    expect(res.body.errors).toEqual([{ field: 'email', message: 'Email is already registered' }]);
  });

  it('409 on race (create throws duplicate key)', async () => {
    model.exists.mockResolvedValueOnce(null as any);
    await request(app.getHttpServer()).post('/api/auth/register').send(good).expect(409);
  });

  it.each([
    ['bad email', { email: 'nope' }],
    ['short password', { password: 'a1' }],
    ['no digit', { password: 'abcdefgh' }],
    ['no letter', { password: '12345678' }],
    ['consent false', { consentAccepted: false }],
    ['consent as string', { consentAccepted: 'true' }],
    ['consent missing', { consentAccepted: undefined }],
    ['blank name', { name: '   ' }],
    ['role injection', { role: 'admin' }],
  ])('400: %s', async (_name, patch) => {
    const before = store.length;
    await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({ ...good, email: 'x@y.com', ...patch })
      .expect(400);
    expect(store.length).toBe(before);
  });

  it('service normalises even without pipe transform', async () => {
    const svc = new AuthService(model as any, {} as any);
    const out = await svc.register({ name: ' Z ', email: ' Z@Z.com ', password: 'Passw0rdX', consentAccepted: true });
    expect(out.email).toBe('z@z.com');
  });
});
