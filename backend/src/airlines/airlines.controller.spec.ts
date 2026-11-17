import 'reflect-metadata';
import { ROLES_KEY } from '../auth/decorators';
import { Role } from '../common/enums';
import { AirlinesController } from './airlines.controller';

describe('AirlinesController authorization metadata', () => {
  it('restricts airline creation to admins', () => {
    expect(Reflect.getMetadata(ROLES_KEY, AirlinesController.prototype.create)).toEqual([
      Role.ADMIN,
    ]);
  });

  it('restricts profile editing to airline moderators', () => {
    expect(
      Reflect.getMetadata(ROLES_KEY, AirlinesController.prototype.updateMyAirline),
    ).toEqual([Role.AIRLINE_MODERATOR]);
  });
});
