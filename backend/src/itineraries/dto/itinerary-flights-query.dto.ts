import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Max, Min } from 'class-validator';

export class ItineraryFlightsQueryDto {
  @ApiPropertyOptional({ default: 1, minimum: 1, maximum: 9 })
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(9)
  adults?: number;

  @ApiPropertyOptional({ default: 0, minimum: 0, maximum: 9 })
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(9)
  children?: number;

  @ApiPropertyOptional({ default: 0, minimum: 0, maximum: 9 })
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(9)
  infants?: number;

  @ApiPropertyOptional({ example: 'economy' })
  @IsOptional() @IsString()
  cabinClass?: string;
}