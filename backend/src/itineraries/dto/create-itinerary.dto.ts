import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsDateString,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import {
  ITINERARY_COUNTRIES_MAX,
  ITINERARY_COUNTRY_MAX,
  ITINERARY_TITLE_MAX,
} from '../itinerary.constants';

export class CreateItineraryDto {
  @ApiProperty({ example: 'Two weeks in Italy and France' })
  @IsString() @IsNotEmpty() @MaxLength(ITINERARY_TITLE_MAX)
  title!: string;

  @ApiProperty({
    type: [String],
    example: ['Italy', 'France'],
    description: 'One or more countries (ITN-01), no duplicates',
    minItems: 1,
    maxItems: ITINERARY_COUNTRIES_MAX,
  })
  @Transform(({ value }) =>
    Array.isArray(value) ? value.map((c) => (typeof c === 'string' ? c.trim() : c)) : value,
  )
  @IsArray()
  @ArrayNotEmpty({ message: 'Add at least one country' })
  @ArrayMaxSize(ITINERARY_COUNTRIES_MAX)
  @ArrayUnique((c: unknown) => (typeof c === 'string' ? c.toLowerCase() : c), {
    message: 'Each country can only be listed once',
  })
  @IsString({ each: true })
  @IsNotEmpty({ each: true })
  @MaxLength(ITINERARY_COUNTRY_MAX, { each: true })
  countries!: string[];

  @ApiProperty({ example: '2026-12-20' })
  @IsDateString()
  startDate!: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional() @IsBoolean()
  isPublic?: boolean;
}