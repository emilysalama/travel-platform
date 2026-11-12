import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { CreateFlightBookingDto } from '../dto/create-flight-booking.dto';
import { CabinClass } from '../../flights/enums/cabin-class.enum';
import { PassengerType } from '../enums/passenger-type.enum';

describe('Passenger list validation (FLT-12, FLT-19)', () => {
  it('should pass with valid adult and child passengers', async () => {
    const dto = plainToInstance(CreateFlightBookingDto, {
      flightId: '672fd3456789abcd12345678',
      cabinClass: CabinClass.ECONOMY,
      passengers: [
        {
          fullName: 'Adult Passenger',
          dateOfBirth: '1990-01-01',
          passportNumber: 'A11223344',
          type: PassengerType.ADULT,
          extraBags: 1,
        },
        {
          fullName: 'Child Passenger',
          dateOfBirth: '2018-05-10',
          passportNumber: 'C55667788',
          type: PassengerType.CHILD,
          extraBags: 0,
        },
      ],
    });

    const errors = await validate(dto);
    expect(errors.length).toBe(0);
  });

  it('should fail if no adult passenger is included (FLT-12)', async () => {
    const dto = plainToInstance(CreateFlightBookingDto, {
      flightId: '672fd3456789abcd12345678',
      cabinClass: CabinClass.ECONOMY,
      passengers: [
        {
          fullName: 'Child Passenger',
          dateOfBirth: '2018-05-10',
          passportNumber: 'C55667788',
          type: PassengerType.CHILD,
        },
      ],
    });

    const errors = await validate(dto);
    expect(errors.some((e) => e.property === 'passengers')).toBe(true);
  });

  it('should fail if infants exceed adult count (FLT-12)', async () => {
    const dto = plainToInstance(CreateFlightBookingDto, {
      flightId: '672fd3456789abcd12345678',
      cabinClass: CabinClass.ECONOMY,
      passengers: [
        {
          fullName: 'Adult Passenger',
          dateOfBirth: '1990-01-01',
          passportNumber: 'A11223344',
          type: PassengerType.ADULT,
        },
        {
          fullName: 'Infant One',
          dateOfBirth: '2026-01-01',
          passportNumber: 'INF11111',
          type: PassengerType.INFANT,
        },
        {
          fullName: 'Infant Two',
          dateOfBirth: '2026-03-01',
          passportNumber: 'INF22222',
          type: PassengerType.INFANT,
        },
      ],
    });

    const errors = await validate(dto);
    expect(errors.some((e) => e.property === 'passengers')).toBe(true);
  });

  it('should fail if an adult passenger DOB indicates under 12 years old', async () => {
    const dto = plainToInstance(CreateFlightBookingDto, {
      flightId: '672fd3456789abcd12345678',
      cabinClass: CabinClass.ECONOMY,
      passengers: [
        {
          fullName: 'False Adult',
          dateOfBirth: '2020-01-01', // 6 years old, not adult
          passportNumber: 'A11223344',
          type: PassengerType.ADULT,
        },
      ],
    });

    const errors = await validate(dto);
    expect(errors.some((e) => e.property === 'passengers')).toBe(true);
  });
});
