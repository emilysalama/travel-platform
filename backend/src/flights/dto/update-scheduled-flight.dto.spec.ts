import { plainToInstance } from 'class-transformer';
import { validate, ValidationError } from 'class-validator';
import { UpdateScheduledFlightDto } from './update-scheduled-flight.dto';

function properties(errors: ValidationError[]): string[] {
  return errors.flatMap((error) => [
    error.property,
    ...properties(error.children ?? []),
  ]);
}

describe('UpdateScheduledFlightDto (FLT-05)', () => {
  it('accepts local schedule times and valid cabin price/capacity changes', async () => {
    const dto = plainToInstance(UpdateScheduledFlightDto, {
      departureLocalDateTime: '2028-12-01T09:30',
      cabins: [{ cabinClass: 'Economy', price: 225, totalSeats: 140 }],
    });
    expect(await validate(dto)).toHaveLength(0);
  });

  it('rejects timezone-offset times, nonpositive prices, fractional seats and repeated cabins', async () => {
    const dto = plainToInstance(UpdateScheduledFlightDto, {
      departureLocalDateTime: '2028-12-01T09:30Z',
      cabins: [
        { cabinClass: 'Economy', price: 0, totalSeats: 1.5 },
        { cabinClass: 'Economy', price: 100 },
      ],
    });
    expect(properties(await validate(dto))).toEqual(
      expect.arrayContaining(['departureLocalDateTime', 'cabins']),
    );
  });
});
