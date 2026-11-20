import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  Equals,
  IsBoolean,
  IsEmail,
  IsNotEmpty,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import { PASSWORD_MESSAGE, PASSWORD_REGEX } from '../../common/constants';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class RegisterDto {
  @ApiProperty({ example: 'Emily Salama' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'Name is required' })
  @MaxLength(100)
  name: string;

  @ApiProperty({ example: 'emily@example.com' })
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail({}, { message: 'Email is invalid' })
  @MaxLength(254)
  email: string;

  @ApiProperty({ example: 'Passw0rdX', minLength: 8 })
  @IsString()
  @Matches(PASSWORD_REGEX, { message: PASSWORD_MESSAGE })
  // bcrypt only uses the first 72 bytes
  @MaxLength(72)
  password: string;

  @ApiProperty({
    example: true,
    description: 'Terms-and-privacy consent. Must be true.',
  })
  @IsBoolean({ message: 'You must accept the terms and privacy policy' })
  @Equals(true, { message: 'You must accept the terms and privacy policy' })
  consentAccepted: boolean;
}
