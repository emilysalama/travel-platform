import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsInt, IsNotEmpty, IsOptional, IsString, MaxLength, Min } from 'class-validator';
import { CITY_MAX } from '../itinerary.constants';

export class CreateDayDto {
  @ApiProperty({ example: 'Rome' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString() @IsNotEmpty() @MaxLength(CITY_MAX)
  city!: string;

  @ApiPropertyOptional({ description: 'Insert at this day number. Default: append at the end.', minimum: 1 })
  @IsOptional() @Type(() => Number) @IsInt() @Min(1)
  position?: number;
}