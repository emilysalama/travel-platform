import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsNotEmpty, IsNumber, IsOptional, IsString, Length, Max, MaxLength, Min } from 'class-validator';
import { CITY_MAX, MAX_AMOUNT, TRANSPORT_MODE_MAX } from '../itinerary.constants';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class CreateTransportCostDto {
  @ApiProperty({ example: 'Rome' })
  @Transform(trim) @IsString() @IsNotEmpty() @MaxLength(CITY_MAX)
  fromCity!: string;

  @ApiProperty({ example: 'Florence' })
  @Transform(trim) @IsString() @IsNotEmpty() @MaxLength(CITY_MAX)
  toCity!: string;

  @ApiPropertyOptional({ example: 'train' })
  @IsOptional() @IsString() @MaxLength(TRANSPORT_MODE_MAX)
  mode?: string;

  @ApiProperty({ example: 45 })
  @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(MAX_AMOUNT)
  amount!: number;

  @ApiProperty({ example: 'EUR' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  @IsString() @Length(3, 3)
  currency!: string;
}