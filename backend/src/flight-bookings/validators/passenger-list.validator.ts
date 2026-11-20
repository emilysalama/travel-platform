import {
  registerDecorator,
  ValidationArguments,
  ValidationOptions,
} from 'class-validator';
import { PassengerType } from '../enums/passenger-type.enum';
import { PassengerDto } from '../dto/passenger.dto';

function calculateAge(dob: Date, referenceDate: Date = new Date()): number {
  let age = referenceDate.getFullYear() - dob.getFullYear();
  const m = referenceDate.getMonth() - dob.getMonth();
  if (m < 0 || (m === 0 && referenceDate.getDate() < dob.getDate())) {
    age--;
  }
  return age;
}

export function IsValidPassengerList(validationOptions?: ValidationOptions) {
  return function (object: object, propertyName: string) {
    registerDecorator({
      name: 'isValidPassengerList',
      target: object.constructor,
      propertyName: propertyName,
      options: validationOptions,
      validator: {
        validate(passengers: PassengerDto[], args: ValidationArguments) {
          if (!Array.isArray(passengers) || passengers.length === 0) {
            return false;
          }

          let adultCount = 0;
          let infantCount = 0;
          const today = new Date();

          for (const p of passengers) {
            if (!p.type || !p.dateOfBirth) continue;
            const dob = new Date(p.dateOfBirth);
            if (isNaN(dob.getTime())) return false;

            const age = calculateAge(dob, today);

            // FLT-12: Validate passenger type against date of birth
            if (p.type === PassengerType.ADULT) {
              if (age < 12) return false;
              adultCount++;
            } else if (p.type === PassengerType.CHILD) {
              if (age < 2 || age >= 12) return false;
            } else if (p.type === PassengerType.INFANT) {
              if (age >= 2 || age < 0) return false;
              infantCount++;
            }
          }

          // FLT-12: Each booking needs at least one adult and no more infants than adults
          if (adultCount < 1) return false;
          if (infantCount > adultCount) return false;

          return true;
        },
        defaultMessage() {
          return 'Invalid passengers: Each booking requires at least one adult (age 12+), infants (age <2) cannot exceed adults, and children must be aged 2-11.';
        },
      },
    });
  };
}
