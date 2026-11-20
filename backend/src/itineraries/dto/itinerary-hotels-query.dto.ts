import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';

export class ItineraryHotelsQueryDto {
  @ApiPropertyOptional({ default: 1, minimum: 1, maximum: 40 })
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(40)
  guests?: number;

  @ApiPropertyOptional({ default: 1, minimum: 1, maximum: 10 })
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(10)
  rooms?: number;
}