import { BadRequestException } from '@nestjs/common';
import type { AuthUser } from '../auth/auth-user.interface';
import { BookingStatus, ProviderType, Role } from '../common/enums';
import { HotelsController } from './hotels.controller';
import { HotelsService } from './hotels.service';

describe('HTL-22 hotel reservations: page and status', () => {
  const hotelId = '6aff51b663296fb91d5f9245';
  const moderator: AuthUser = {
    id: 'u1',
    name: 'Moderator A',
    email: 'moda@example.com',
    role: Role.HOTEL_MODERATOR,
    providerType: ProviderType.HOTEL,
    providerId: hotelId,
    mustChangePassword: false,
  };

  const getHotelReservations = jest.fn().mockResolvedValue({ data: [] });
  const controller = new HotelsController({
    getHotelReservations,
  } as unknown as HotelsService);

  beforeEach(() => getHotelReservations.mockClear());

  it('defaults to page 1 with no status filter', async () => {
    await controller.getHotelReservations(hotelId, moderator);
    expect(getHotelReservations).toHaveBeenCalledWith(hotelId, 1, undefined);
  });

  it('passes the page and status through', async () => {
    await controller.getHotelReservations(
      hotelId,
      moderator,
      '2',
      BookingStatus.CANCELLED,
    );
    expect(getHotelReservations).toHaveBeenCalledWith(
      hotelId,
      2,
      BookingStatus.CANCELLED,
    );
  });

  it('rejects an invalid page or status', async () => {
    await expect(
      controller.getHotelReservations(hotelId, moderator, '0'),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      controller.getHotelReservations(hotelId, moderator, 'abc'),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      controller.getHotelReservations(hotelId, moderator, '1', 'Lost'),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(getHotelReservations).not.toHaveBeenCalled();
  });
});
