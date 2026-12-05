import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CitiesQueryDto } from './cities-query.dto';

describe('CitiesQueryDto (GEN-12)', () => {
  it('accepts no filter', async () => {
    expect(await validate(plainToInstance(CitiesQueryDto, {}))).toHaveLength(0);
  });

  it('normalises the country code to upper case', async () => {
    const dto = plainToInstance(CitiesQueryDto, { countryCode: ' eg ' });
    expect(await validate(dto)).toHaveLength(0);
    expect(dto.countryCode).toBe('EG');
  });

  it('rejects a country code that is not 2 letters', async () => {
    const errors = await validate(
      plainToInstance(CitiesQueryDto, { countryCode: 'EGY' }),
    );
    expect(errors[0]?.constraints).toEqual({
      matches: 'countryCode must be a 2-letter country code',
    });
  });
});
