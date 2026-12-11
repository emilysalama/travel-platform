import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { CITY_MAX, DAY_NOTES_MAX } from '../itinerary.constants';

/** ITN-05: change a day's city and/or notes. At least one field is required. */
export class UpdateDayDto {
  @ApiPropertyOptional({ example: 'Luxor' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsOptional() @IsString() @IsNotEmpty() @MaxLength(CITY_MAX)
  city?: string;

  @ApiPropertyOptional({ example: 'Karnak at sunrise', maxLength: DAY_NOTES_MAX, description: 'Empty string clears the notes' })
  @IsOptional() @IsString() @MaxLength(DAY_NOTES_MAX)
  notes?: string;
}
