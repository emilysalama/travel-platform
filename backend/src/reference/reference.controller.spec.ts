import 'reflect-metadata';
import { IS_PUBLIC_KEY } from '../auth/decorators';
import { ReferenceController } from './reference.controller';

describe('ReferenceController', () => {
  it('keeps the airports endpoint public', () => {
    expect(
      Reflect.getMetadata(IS_PUBLIC_KEY, ReferenceController.prototype.getAirports),
    ).toBe(true);
  });
});
