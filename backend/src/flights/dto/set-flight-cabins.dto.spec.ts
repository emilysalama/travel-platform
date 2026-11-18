import { plainToInstance } from 'class-transformer';
import { validate, ValidationError } from 'class-validator';
import {
  CabinInventoryInputDto,
  SetFlightCabinsDto,
} from './set-flight-cabins.dto';
import { CabinClass } from '../enums/cabin-class.enum';

function messages(errors: ValidationError[]): string[] {
  return errors.flatMap((error) => [
    ...Object.values(error.constraints ?? {}),
    ...messages(error.children ?? []),
  ]);
}

const validCabin = {
  cabinClass: CabinClass.ECONOMY,
  price: 250,
  totalSeats: 150,
  freeBaggageCount: 1,
  baggageMaxWeightKg: 23,
};

describe('SetFlightCabinsDto validation (FLT-04)', () => {
  it('accepts all four supported categories and their cabin fields', async () => {
    const dto = plainToInstance(SetFlightCabinsDto, {
      cabins: [
        validCabin,
        { ...validCabin, cabinClass: CabinClass.PREMIUM_ECONOMY },
        { ...validCabin, cabinClass: CabinClass.BUSINESS },
        { ...validCabin, cabinClass: CabinClass.FIRST },
      ],
    });

    expect(await validate(dto)).toHaveLength(0);
  });

  it('rejects unsupported and duplicate cabin categories', async () => {
    const dto = plainToInstance(SetFlightCabinsDto, {
      cabins: [
        validCabin,
        validCabin,
        { ...validCabin, cabinClass: 'Comfort' },
      ],
    });

    const validationMessages = messages(await validate(dto));
    expect(validationMessages).toContain(
      'A cabin category can appear only once per flight',
    );
    expect(validationMessages).toContain(
      'cabinClass must be one of the following values: Economy, Premium Economy, Business, First',
    );
  });

  it('requires a positive price and a positive whole-number seat count', async () => {
    const zeroPrice = plainToInstance(CabinInventoryInputDto, {
      ...validCabin,
      price: 0,
    });
    const fractionalSeats = plainToInstance(CabinInventoryInputDto, {
      ...validCabin,
      totalSeats: 1.5,
    });
    const zeroSeats = plainToInstance(CabinInventoryInputDto, {
      ...validCabin,
      totalSeats: 0,
    });

    expect(messages(await validate(zeroPrice))).toContain(
      'price must be a positive number',
    );
    expect(messages(await validate(fractionalSeats))).toContain(
      'totalSeats must be an integer number',
    );
    expect(messages(await validate(zeroSeats))).toContain(
      'totalSeats must not be less than 1',
    );
  });

  it('requires a nonnegative whole-number free baggage count and weight', async () => {
    const fractionalCount = plainToInstance(CabinInventoryInputDto, {
      ...validCabin,
      freeBaggageCount: 1.5,
    });
    const negativeCount = plainToInstance(CabinInventoryInputDto, {
      ...validCabin,
      freeBaggageCount: -1,
    });
    const negativeWeight = plainToInstance(CabinInventoryInputDto, {
      ...validCabin,
      baggageMaxWeightKg: -1,
    });

    expect(messages(await validate(fractionalCount))).toContain(
      'freeBaggageCount must be an integer number',
    );
    expect(messages(await validate(negativeCount))).toContain(
      'freeBaggageCount must not be less than 0',
    );
    expect(messages(await validate(negativeWeight))).toContain(
      'baggageMaxWeightKg must not be less than 0',
    );
  });
});
