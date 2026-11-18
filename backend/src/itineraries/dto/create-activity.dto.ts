import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { ACTIVITY_DESCRIPTION_MAX, ACTIVITY_TITLE_MAX, TIME_REGEX } from '../itinerary.constants';

export class CreateActivityDto {
  @ApiProperty({ example: 'Colosseum tour' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString() @IsNotEmpty() @MaxLength(ACTIVITY_TITLE_MAX)
  title!: string;

  @ApiPropertyOptional({ example: 'Guided tour with tickets booked' })
  @IsOptional() @IsString() @MaxLength(ACTIVITY_DESCRIPTION_MAX)
  description?: string;

  @ApiPropertyOptional({ example: '09:30', description: 'HH:mm' })
  @IsOptional() @Matches(TIME_REGEX, { message: 'startTime must be HH:mm' })
  startTime?: string;

  @ApiPropertyOptional({ example: '11:30', description: 'HH:mm' })
  @IsOptional() @Matches(TIME_REGEX, { message: 'endTime must be HH:mm' })
  endTime?: string;
}