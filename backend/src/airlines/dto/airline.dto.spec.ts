import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateAirlineDto } from './create-airline.dto';

describe('CreateAirlineDto', () => {
  it('trims the name and normalizes the unique code to uppercase', async () => {
    const dto = plainToInstance(CreateAirlineDto, {
      name: ' Cairo Air ',
      code: ' ca ',
    });

    expect(await validate(dto)).toHaveLength(0);
    expect(dto).toMatchObject({ name: 'Cairo Air', code: 'CA' });
  });

  it('requires both name and code', async () => {
    const dto = plainToInstance(CreateAirlineDto, { name: '', code: '' });
    const errors = await validate(dto);
    expect(errors.map((error) => error.property)).toEqual(
      expect.arrayContaining(['name', 'code']),
    );
  });
});
