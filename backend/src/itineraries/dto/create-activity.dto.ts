import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { ACTIVITY_DESCRIPTION_MAX, ACTIVITY_TITLE_MAX, MAX_AMOUNT, TIME_REGEX } from '../itinerary.constants';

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

  @ApiPropertyOptional({
    example: 700,
    minimum: 0,
    nullable: true,
    description: 'Optional cost (ITN-10), counted under Activities in the budget. null removes it.',
  })
  @IsOptional() @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(MAX_AMOUNT)
  cost?: number | null;

  @ApiPropertyOptional({ example: 'EGP', description: 'Currency of the cost; required when cost is set' })
  @ValidateIf((o: CreateActivityDto) => o.cost !== undefined && o.cost !== null)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  @IsString({ message: 'currency is required when cost is set' })
  @Length(3, 3, { message: 'currency must be a 3-letter code' })
  currency?: string;
}