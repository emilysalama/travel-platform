
import {
  beforeAll,
  afterAll,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals';

import { INestApplication } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { getModelToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import request from 'supertest';

import { ACCESS_COOKIE } from '../common/constants';
import { AccountStatus, Role } from '../common/enums';
import { User } from '../users/schemas/user.schema';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { AllExceptionsFilter } from '../common/filters/all-exceptions.filter';

import { AdminProvidersController } from './admin-providers.controller';
import { AdminProvidersService } from './admin-providers.service';

describe('Admin Providers HTTP authorization', () => {
  let app: INestApplication;
  let jwt: JwtService;

  const hotelId = '507f1f77bcf86cd799439011';
  const airlineId = '507f1f77bcf86cd799439012';

  const users: Record<string, any> = {};

  const userModel = {
    findById: jest.fn(async (id: string) => users[id] ?? null),
  };

  const providersService = {
    createModerator: jest.fn(async (_dto: any) => ({
      success: true,
    })),

    deactivateHotel: jest.fn(
      async (_hotelId: string, _adminId?: string) => ({
        success: true,
      }),
    ),

    reactivateHotel: jest.fn(
      async (_hotelId: string, _adminId?: string) => ({
        success: true,
      }),
    ),

    deactivateAirline: jest.fn(
      async (_airlineId: string, _adminId?: string) => ({
        success: true,
      }),
    ),

    reactivateAirline: jest.fn(
      async (_airlineId: string, _adminId?: string) => ({
        success: true,
      }),
    ),
  };

  const tokenFor = (id: string) =>
    jwt.sign({ sub: id });

  const withCookie = (
    method: 'post' | 'patch',
    path: string,
    userId?: string,
  ) => {
    const url = `/api/admin/${path}`;

    const httpRequest =
      method === 'post'
        ? request(app.getHttpServer()).post(url)
        : request(app.getHttpServer()).patch(url);

    return userId
      ? httpRequest.set('Cookie', [
          `${ACCESS_COOKIE}=${tokenFor(userId)}`,
        ])
      : httpRequest;
  };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [
        JwtModule.register({
          secret: 'test-secret',
          signOptions: { expiresIn: '15m' },
        }),
      ],

      controllers: [
        AdminProvidersController,
      ],

      providers: [
        {
          provide: getModelToken(User.name),
          useValue: userModel,
        },
        {
          provide: AdminProvidersService,
          useValue: providersService,
        },
        {
          provide: APP_GUARD,
          useClass: JwtAuthGuard,
        },
        {
          provide: APP_GUARD,
          useClass: RolesGuard,
        },
      ],
    }).compile();

    app = module.createNestApplication();

    app.use(cookieParser());
    app.setGlobalPrefix('api');
    app.useGlobalFilters(new AllExceptionsFilter());

    await app.init();

    jwt = module.get(JwtService);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    Object.keys(users).forEach(
      (key) => delete users[key],
    );

    users['regular-user'] = {
      id: 'regular-user',
      name: 'Regular User',
      email: 'user@example.com',
      role: Role.USER,
      status: AccountStatus.ACTIVE,
      mustChangePassword: false,
    };

    users['hotel-moderator'] = {
      id: 'hotel-moderator',
      name: 'Hotel Moderator',
      email: 'moderator@example.com',
      role: Role.HOTEL_MODERATOR,
      status: AccountStatus.ACTIVE,
      mustChangePassword: false,
    };

    users['admin-user'] = {
      id: 'admin-user',
      name: 'Administrator',
      email: 'admin@example.com',
      role: Role.ADMIN,
      status: AccountStatus.ACTIVE,
      mustChangePassword: false,
    };

    jest.clearAllMocks();
  });

  // ==========================================
  // ACC-13 - MODERATOR CREATION AUTHORIZATION
  // ==========================================

  it('returns 401 for unauthenticated moderator creation', async () => {
    await withCookie(
      'post',
      'moderators',
    )
      .send({})
      .expect(401);

    expect(
      providersService.createModerator,
    ).not.toHaveBeenCalled();
  });

  it('returns 403 when a regular user creates a moderator', async () => {
    await withCookie(
      'post',
      'moderators',
      'regular-user',
    )
      .send({})
      .expect(403);

    expect(
      providersService.createModerator,
    ).not.toHaveBeenCalled();
  });

  // ==========================================
  // ACC-15 - HOTEL HTTP AUTHORIZATION
  // ==========================================

  it('returns 403 when a hotel moderator deactivates a hotel', async () => {
    await withCookie(
      'patch',
      `providers/hotel/${hotelId}/deactivate`,
      'hotel-moderator',
    ).expect(403);

    expect(
      providersService.deactivateHotel,
    ).not.toHaveBeenCalled();
  });

  it('returns 403 when a regular user reactivates a hotel', async () => {
    await withCookie(
      'patch',
      `providers/hotel/${hotelId}/reactivate`,
      'regular-user',
    ).expect(403);

    expect(
      providersService.reactivateHotel,
    ).not.toHaveBeenCalled();
  });

  it('allows an administrator to deactivate a hotel', async () => {
    await withCookie(
      'patch',
      `providers/hotel/${hotelId}/deactivate`,
      'admin-user',
    ).expect(200);

    expect(
      providersService.deactivateHotel,
    ).toHaveBeenCalledWith(
      hotelId,
      'admin-user',
    );
  });

  it('allows an administrator to reactivate a hotel', async () => {
    await withCookie(
      'patch',
      `providers/hotel/${hotelId}/reactivate`,
      'admin-user',
    ).expect(200);

    expect(
      providersService.reactivateHotel,
    ).toHaveBeenCalledWith(
      hotelId,
      'admin-user',
    );
  });

  // ==========================================
  // ACC-15 - AIRLINE HTTP AUTHORIZATION
  // ==========================================

  it('returns 401 for unauthenticated airline deactivation', async () => {
    await withCookie(
      'patch',
      `providers/airline/${airlineId}/deactivate`,
    ).expect(401);

    expect(
      providersService.deactivateAirline,
    ).not.toHaveBeenCalled();
  });

  it('returns 403 when a regular user deactivates an airline', async () => {
    await withCookie(
      'patch',
      `providers/airline/${airlineId}/deactivate`,
      'regular-user',
    ).expect(403);

    expect(
      providersService.deactivateAirline,
    ).not.toHaveBeenCalled();
  });

  it('returns 403 when a hotel moderator reactivates an airline', async () => {
    await withCookie(
      'patch',
      `providers/airline/${airlineId}/reactivate`,
      'hotel-moderator',
    ).expect(403);

    expect(
      providersService.reactivateAirline,
    ).not.toHaveBeenCalled();
  });

  it('allows an administrator to deactivate an airline', async () => {
    await withCookie(
      'patch',
      `providers/airline/${airlineId}/deactivate`,
      'admin-user',
    ).expect(200);

    expect(
      providersService.deactivateAirline,
    ).toHaveBeenCalledWith(
      airlineId,
      'admin-user',
    );
  });

  it('allows an administrator to reactivate an airline', async () => {
    await withCookie(
      'patch',
      `providers/airline/${airlineId}/reactivate`,
      'admin-user',
    ).expect(200);

    expect(
      providersService.reactivateAirline,
    ).toHaveBeenCalledWith(
      airlineId,
      'admin-user',
    );
  });
});
