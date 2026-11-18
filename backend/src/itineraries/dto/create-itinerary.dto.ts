import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsDateString, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { ITINERARY_COUNTRY_MAX, ITINERARY_TITLE_MAX } from '../itinerary.constants';

export class CreateItineraryDto {
  @ApiProperty({ example: 'Two weeks in Italy' })
  @IsString() @IsNotEmpty() @MaxLength(ITINERARY_TITLE_MAX)
  title!: string;

  @ApiProperty({ example: 'Italy' })
  @IsString() @IsNotEmpty() @MaxLength(ITINERARY_COUNTRY_MAX)
  country!: string;

  @ApiProperty({ example: '2026-12-20' })
  @IsDateString()
  startDate!: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional() @IsBoolean()
  isPublic?: boolean;
}