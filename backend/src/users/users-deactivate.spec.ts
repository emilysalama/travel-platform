import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { AccountStatus, BookingStatus, Role } from '../common/enums';
import { DELETED_USER_NAME, publicUserName } from './user-display';
import { UsersService } from './users.service';

describe('UsersService.deactivateMe (ACC-12)', () => {
  let user: any;
  let userModel: any;
  let flightModel: any;
  let hotelModel: any;
  let service: UsersService;

  beforeEach(() => {
    user = {
      _id: 'u1',
      role: Role.USER,
      status: AccountStatus.ACTIVE,
      passwordHash: bcrypt.hashSync('Passw0rdX', 4),
    };
    userModel = {
      findById: jest.fn(() => ({ select: jest.fn().mockResolvedValue(user) })),
      findOneAndUpdate: jest.fn().mockResolvedValue({ _id: 'u1' }),
      distinct: jest.fn(),
    };
    flightModel = { countDocuments: jest.fn().mockResolvedValue(0) };
    hotelModel = { countDocuments: jest.fn().mockResolvedValue(0) };
    service = new UsersService(userModel, {} as any, flightModel, hotelModel);
  });

  it('deactivates, ends every session and keeps the data', async () => {
    await service.deactivateMe('u1', { password: 'Passw0rdX' });
    const [filter, update] = userModel.findOneAndUpdate.mock.calls[0];
    expect(filter).toEqual({ _id: 'u1', role: Role.USER, status: AccountStatus.ACTIVE });
    expect(update).toEqual({ $set: { status: AccountStatus.DEACTIVATED, refreshTokens: [] } });
  });

  it('only counts Confirmed flights with a future departure and Confirmed stays not yet over', async () => {
    await service.deactivateMe('u1', { password: 'Passw0rdX' });
    const f = flightModel.countDocuments.mock.calls[0][0];
    expect(f.user).toBe('u1');
    expect(f.status).toBe(BookingStatus.CONFIRMED);
    expect(f['segments.departureTime'].$gt).toBeInstanceOf(Date);
    const h = hotelModel.countDocuments.mock.calls[0][0];
    expect(h.userId).toBe('u1');
    expect(h.status).toBe(BookingStatus.CONFIRMED);
    expect(h.checkOut.$gt).toBeInstanceOf(Date);
  });

  it.each([
    ['a flight', 1, 0],
    ['a hotel stay', 0, 2],
    ['both', 1, 1],
  ])('is blocked (409) with upcoming Confirmed bookings: %s', async (_n, flights, hotels) => {
    flightModel.countDocuments.mockResolvedValue(flights);
    hotelModel.countDocuments.mockResolvedValue(hotels);
    const err: any = await service.deactivateMe('u1', { password: 'Passw0rdX' }).catch((e) => e);
    expect(err).toBeInstanceOf(ConflictException);
    expect(err.getResponse().errors[0].field).toBe('bookings');
    expect(userModel.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it('rejects a wrong password (400) before looking at bookings', async () => {
    const err: any = await service.deactivateMe('u1', { password: 'Nope12345' }).catch((e) => e);
    expect(err).toBeInstanceOf(BadRequestException);
    expect(err.getResponse().errors[0].field).toBe('password');
    expect(flightModel.countDocuments).not.toHaveBeenCalled();
    expect(userModel.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it.each([Role.ADMIN, Role.HOTEL_MODERATOR, Role.AIRLINE_MODERATOR])(
    'refuses %s accounts (403)',
    async (role) => {
      user.role = role;
      await expect(service.deactivateMe('u1', { password: 'Passw0rdX' })).rejects.toBeInstanceOf(ForbiddenException);
      expect(userModel.findOneAndUpdate).not.toHaveBeenCalled();
    },
  );

  it('rejects a missing or already deactivated user (401)', async () => {
    user.status = AccountStatus.DEACTIVATED;
    await expect(service.deactivateMe('u1', { password: 'Passw0rdX' })).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('is refused if the account changed state during the request', async () => {
    userModel.findOneAndUpdate.mockResolvedValue(null);
    await expect(service.deactivateMe('u1', { password: 'Passw0rdX' })).rejects.toBeInstanceOf(UnauthorizedException);
  });
});

describe('deactivated-user helpers', () => {
  it('deactivatedUserIds asks for deactivated users only', async () => {
    const userModel: any = { distinct: jest.fn().mockResolvedValue(['a', 'b']) };
    const service = new UsersService(userModel, {} as any, {} as any, {} as any);
    await expect(service.deactivatedUserIds()).resolves.toEqual(['a', 'b']);
    expect(userModel.distinct).toHaveBeenCalledWith('_id', { status: AccountStatus.DEACTIVATED });
  });

  it('publicUserName shows "Deleted user" for deactivated or missing authors', () => {
    expect(publicUserName({ name: 'Sara', status: AccountStatus.ACTIVE })).toBe('Sara');
    expect(publicUserName({ name: 'Sara', status: AccountStatus.SUSPENDED })).toBe('Sara');
    expect(publicUserName({ name: 'Sara', status: AccountStatus.DEACTIVATED })).toBe(DELETED_USER_NAME);
    expect(publicUserName(null)).toBe(DELETED_USER_NAME);
    expect(publicUserName(undefined)).toBe(DELETED_USER_NAME);
  });
});
