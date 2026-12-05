import 'reflect-metadata';
import { PATH_METADATA } from '@nestjs/common/constants';
import { IS_PUBLIC_KEY } from '../auth/decorators';
import { ReferenceController } from './reference.controller';

describe('ReferenceController', () => {
  const handlers = [
    'getAirports',
    'getCountries',
    'getCities',
    'getCurrencies',
  ] as const;

  const handler = (name: (typeof handlers)[number]) =>
    Object.getOwnPropertyDescriptor(ReferenceController.prototype, name)
      ?.value as object;

  it.each(handlers)('keeps %s public', (name) => {
    expect(Reflect.getMetadata(IS_PUBLIC_KEY, handler(name))).toBe(true);
  });

  it('serves the reference lists at /airports, /countries, /cities and /currencies', () => {
    const paths = handlers.map(
      (name) => Reflect.getMetadata(PATH_METADATA, handler(name)) as string,
    );
    expect(paths).toEqual(['airports', 'countries', 'cities', 'currencies']);
  });
});
