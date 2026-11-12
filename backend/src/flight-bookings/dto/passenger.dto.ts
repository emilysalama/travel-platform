import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsISO8601,
  IsNotEmpty,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';
import { PassengerType } from '../enums/passenger-type.enum';

export class PassengerDto {
  @ApiProperty({ example: 'John Doe', description: 'Passenger full name as on passport/ID' })
  @IsNotEmpty()
  @IsString()
  fullName: string;

  @ApiProperty({
    example: '1995-05-15',
    description: 'Date of birth (YYYY-MM-DD) validated against passenger type',
  })
  @IsNotEmpty()
  @IsISO8601({ strict: false })
  dateOfBirth: string;

  @ApiProperty({ example: 'A12345678', description: 'Passport or national ID number' })
  @IsNotEmpty()
  @IsString()
  passportNumber: string;

  @ApiProperty({
    enum: PassengerType,
    example: PassengerType.ADULT,
    description: 'Passenger type (adult: 12+, child: 2-11, infant: <2)',
  })
  @IsNotEmpty()
  @IsEnum(PassengerType)
  type: PassengerType;

  @ApiPropertyOptional({
    example: 1,
    default: 0,
    minimum: 0,
    description: 'Extra baggage count requested beyond free allowance',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  extraBags?: number = 0;

  @ApiPropertyOptional({
    example: '14A',
    description: 'Optional chosen seat number (FLT-28)',
  })
  @IsOptional()
  @IsString()
  seatNumber?: string;
}
