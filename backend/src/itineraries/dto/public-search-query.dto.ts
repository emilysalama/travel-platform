import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { DAYS_MAX } from '../itinerary.constants';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class PublicSearchQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ description: 'Keyword in the title, a country or a city (ITN-21)' })
  @IsOptional() @Transform(trim) @IsString() @MaxLength(100)
  q?: string;

  @ApiPropertyOptional({
    description: "Exact country name (case-insensitive); matches any of the itinerary's countries",
  })
  @IsOptional() @Transform(trim) @IsString() @MaxLength(100)
  country?: string;

  @ApiPropertyOptional({ description: 'Exact city name (case-insensitive); matches any day of the itinerary' })
  @IsOptional() @Transform(trim) @IsString() @MaxLength(100)
  city?: string;

  @ApiPropertyOptional({ minimum: 1, maximum: DAYS_MAX, description: 'Minimum number of days' })
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(DAYS_MAX)
  minDays?: number;

  @ApiPropertyOptional({ minimum: 1, maximum: DAYS_MAX, description: 'Maximum number of days' })
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(DAYS_MAX)
  maxDays?: number;
}