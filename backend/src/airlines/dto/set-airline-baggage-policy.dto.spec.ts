import { plainToInstance } from 'class-transformer';
import { validate, ValidationError } from 'class-validator';
import { SetAirlineBaggagePolicyDto } from './set-airline-baggage-policy.dto';

function messages(errors: ValidationError[]): string[] {
  return errors.flatMap((error) => [
    ...Object.values(error.constraints ?? {}),
    ...messages(error.children ?? []),
  ]);
}

describe('SetAirlineBaggagePolicyDto validation (FLT-08)', () => {
  it('accepts a positive price and a nonnegative whole-number maximum', async () => {
    const dto = plainToInstance(SetAirlineBaggagePolicyDto, {
      extraBagPrice: 50,
      maxExtraBagsPerPassenger: 0,
    });

    expect(await validate(dto)).toHaveLength(0);
  });

  it('rejects nonpositive prices and negative or fractional maxima', async () => {
    const dto = plainToInstance(SetAirlineBaggagePolicyDto, {
      extraBagPrice: 0,
      maxExtraBagsPerPassenger: 1.5,
    });
    const validationMessages = messages(await validate(dto));

    expect(validationMessages).toEqual(
      expect.arrayContaining([
        'extraBagPrice must be a positive number',
        'maxExtraBagsPerPassenger must be an integer number',
      ]),
    );

    const negative = plainToInstance(SetAirlineBaggagePolicyDto, {
      extraBagPrice: -1,
      maxExtraBagsPerPassenger: -1,
    });
    expect(messages(await validate(negative))).toEqual(
      expect.arrayContaining([
        'extraBagPrice must be a positive number',
        'maxExtraBagsPerPassenger must not be less than 0',
      ]),
    );
  });
});
