import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  Matches,
  Min,
  ValidateNested,
} from 'class-validator';
import { CabinClass } from '../enums/cabin-class.enum';

const LOCAL_DATE_TIME_PATTERN = /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d$/;

export class ScheduledCabinUpdateDto {
  @ApiProperty({ enum: CabinClass, example: CabinClass.ECONOMY })
  @IsEnum(CabinClass)
  cabinClass: CabinClass;

  @ApiPropertyOptional({ example: 275, minimum: 0, exclusiveMinimum: true })
  @IsOptional()
  @IsNumber()
  @IsPositive()
  price?: number;

  @ApiPropertyOptional({ example: 160, minimum: 1 })
  @IsOptional()
  @IsInt()
  @Min(1)
  totalSeats?: number;
}

export class UpdateScheduledFlightDto {
  @ApiPropertyOptional({
    example: 'CAI',
    description:
      'New departure IATA code. Requires a new local departure time.',
  })
  @IsOptional()
  @IsString()
  @Matches(/^[A-Za-z]{3}$/)
  departureAirport?: string;

  @ApiPropertyOptional({
    example: 'LHR',
    description: 'New arrival IATA code. Requires a new local arrival time.',
  })
  @IsOptional()
  @IsString()
  @Matches(/^[A-Za-z]{3}$/)
  arrivalAirport?: string;

  @ApiPropertyOptional({
    example: '2026-12-01T08:30',
    description: 'Local departure time at the selected departure airport.',
  })
  @IsOptional()
  @IsString()
  @Matches(LOCAL_DATE_TIME_PATTERN)
  departureLocalDateTime?: string;

  @ApiPropertyOptional({
    example: '2026-12-01T13:10',
    description: 'Local arrival time at the selected arrival airport.',
  })
  @IsOptional()
  @IsString()
  @Matches(LOCAL_DATE_TIME_PATTERN)
  arrivalLocalDateTime?: string;

  @ApiPropertyOptional({ type: [ScheduledCabinUpdateDto] })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayUnique((cabin: ScheduledCabinUpdateDto) => cabin.cabinClass)
  @ValidateNested({ each: true })
  @Type(() => ScheduledCabinUpdateDto)
  cabins?: ScheduledCabinUpdateDto[];
}
