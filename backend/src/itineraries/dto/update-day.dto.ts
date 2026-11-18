import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { CITY_MAX } from '../itinerary.constants';

export class UpdateDayDto {
  @ApiProperty({ example: 'Florence' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString() @IsNotEmpty() @MaxLength(CITY_MAX)
  city!: string;
}