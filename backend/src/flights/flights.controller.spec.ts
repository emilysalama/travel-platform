import 'reflect-metadata';
import { ROLES_KEY } from '../auth/decorators';
import { Role } from '../common/enums';
import { FlightsController } from './flights.controller';

describe('FlightsController authorization metadata', () => {
  it('restricts flight creation to airline moderators', () => {
    const handler = Object.getOwnPropertyDescriptor(
      FlightsController.prototype,
      'create',
    )?.value as object;
    expect(Reflect.getMetadata(ROLES_KEY, handler)).toEqual([
      Role.AIRLINE_MODERATOR,
    ]);
  });

  it('restricts flight cancellation to airline moderators', () => {
    const handler = Object.getOwnPropertyDescriptor(
      FlightsController.prototype,
      'cancelFlight',
    )?.value as object;
    expect(Reflect.getMetadata(ROLES_KEY, handler)).toEqual([
      Role.AIRLINE_MODERATOR,
    ]);
  });

  it('restricts cabin inventory configuration to airline moderators', () => {
    const handler = Object.getOwnPropertyDescriptor(
      FlightsController.prototype,
      'configureCabins',
    )?.value as object;
    expect(Reflect.getMetadata(ROLES_KEY, handler)).toEqual([
      Role.AIRLINE_MODERATOR,
    ]);
  });

  it('restricts cancellation-policy updates to airline moderators', () => {
    const handler = Object.getOwnPropertyDescriptor(
      FlightsController.prototype,
      'setCancellationPolicy',
    )?.value as object;
    expect(Reflect.getMetadata(ROLES_KEY, handler)).toEqual([
      Role.AIRLINE_MODERATOR,
    ]);
  });

  it('restricts baggage policy updates to airline moderators', () => {
    const handler = Object.getOwnPropertyDescriptor(
      FlightsController.prototype,
      'setBaggagePolicy',
    )?.value as object;
    expect(Reflect.getMetadata(ROLES_KEY, handler)).toEqual([
      Role.AIRLINE_MODERATOR,
    ]);
  });

  it('restricts flight booking lists and CSV exports to airline moderators', () => {
    for (const method of ['listFlightBookings', 'exportFlightBookings']) {
      const handler = Object.getOwnPropertyDescriptor(
        FlightsController.prototype,
        method,
      )?.value as object;
      expect(Reflect.getMetadata(ROLES_KEY, handler)).toEqual([
        Role.AIRLINE_MODERATOR,
      ]);
    }
  });

  it('restricts Scheduled flight edits to airline moderators', () => {
    const handler = Object.getOwnPropertyDescriptor(
      FlightsController.prototype,
      'updateSchedule',
    )?.value as object;
    expect(Reflect.getMetadata(ROLES_KEY, handler)).toEqual([
      Role.AIRLINE_MODERATOR,
    ]);
  });
});
