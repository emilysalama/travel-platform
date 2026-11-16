import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export const PHONE_REGEX = /^\+?[0-9][0-9\s\-()]{5,18}[0-9]$/;

export class UpdateProfileDto {
  @ApiPropertyOptional({ example: 'Emily Salama' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'Name cannot be empty' })
  @MaxLength(100)
  name?: string;

  @ApiPropertyOptional({
    example: '+20 100 123 4567',
    description: 'Send an empty string to remove the phone number.',
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  // An empty string is allowed (clears the phone); anything else must look like a phone number
  @ValidateIf((o) => o.phone !== undefined && o.phone !== '')
  @Matches(PHONE_REGEX, { message: 'Phone number is invalid' })
  phone?: string;

  @ApiPropertyOptional({
    example: 'EGP',
    description: 'A currency code used by one of the seeded countries (3 letters).',
  })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  @IsString()
  @Matches(/^[A-Z]{3}$/, { message: 'Currency must be a 3-letter code' })
  preferredCurrency?: string;
}
