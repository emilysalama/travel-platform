import 'reflect-metadata';
import { IS_PUBLIC_KEY, ROLES_KEY } from '../auth/decorators';
import { Role } from '../common/enums';
import { AirlinesController } from './airlines.controller';

describe('AirlinesController authorization metadata', () => {
  it('restricts airline creation to admins', () => {
    const handler = Object.getOwnPropertyDescriptor(
      AirlinesController.prototype,
      'create',
    )?.value as object;
    expect(Reflect.getMetadata(ROLES_KEY, handler)).toEqual([Role.ADMIN]);
  });

  it('restricts profile editing to airline moderators', () => {
    const handler = Object.getOwnPropertyDescriptor(
      AirlinesController.prototype,
      'updateMyAirline',
    )?.value as object;
    expect(Reflect.getMetadata(ROLES_KEY, handler)).toEqual([
      Role.AIRLINE_MODERATOR,
    ]);
  });

  it('restricts airline logo uploads to airline moderators', () => {
    const handler = Object.getOwnPropertyDescriptor(
      AirlinesController.prototype,
      'uploadMyAirlineLogo',
    )?.value as object;
    expect(Reflect.getMetadata(ROLES_KEY, handler)).toEqual([
      Role.AIRLINE_MODERATOR,
    ]);
  });

  it('marks the public airline profile route as public', () => {
    const handler = Object.getOwnPropertyDescriptor(
      AirlinesController.prototype,
      'getPublicById',
    )?.value as object;
    expect(Reflect.getMetadata(IS_PUBLIC_KEY, handler)).toBe(true);
  });

  it.each(['setBaggagePolicy', 'setCancellationPolicy'])(
    'restricts %s to airline moderators',
    (name) => {
      const handler = Object.getOwnPropertyDescriptor(
        AirlinesController.prototype,
        name,
      )?.value as object;
      expect(Reflect.getMetadata(ROLES_KEY, handler)).toEqual([
        Role.AIRLINE_MODERATOR,
      ]);
    },
  );
});
