import { ForbiddenException, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Role } from '../common/enums';
import { FlightBookingsController } from '../flight-bookings/flight-bookings.controller';
import { HotelBookingsController } from '../hotel-bookings/hotel-bookings.controller';
import { RolesGuard } from './roles.guard';

// ACC-11: only registered users can create bookings.
describe('Booking creation is limited to role user', () => {
  const guard = new RolesGuard(new Reflector());

  const contextFor = (handler: (...args: never[]) => unknown, role: Role) =>
    ({
      getHandler: () => handler,
      getClass: () => Object,
      switchToHttp: () => ({ getRequest: () => ({ user: { role } }) }),
    }) as unknown as ExecutionContext;

  const routes = [
    [
      'POST /flight-bookings/hold',
      FlightBookingsController.prototype.holdSeats,
    ],
    ['POST /hotel-bookings', HotelBookingsController.prototype.create],
  ] as const;

  it.each(routes)('%s allows a user', (_name, handler) => {
    expect(guard.canActivate(contextFor(handler, Role.USER))).toBe(true);
  });

  it.each(routes)('%s rejects moderators and admins', (_name, handler) => {
    for (const role of [
      Role.HOTEL_MODERATOR,
      Role.AIRLINE_MODERATOR,
      Role.ADMIN,
    ]) {
      expect(() => guard.canActivate(contextFor(handler, role))).toThrow(
        ForbiddenException,
      );
    }
  });
});
