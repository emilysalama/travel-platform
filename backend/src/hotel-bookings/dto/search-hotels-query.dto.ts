import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
export const HOTEL_SORTS = ['price', 'rating'] as const;
export const SORT_ORDERS = ['asc', 'desc'] as const;

/** Dates of a stay, shared by search and available-rooms. */
export class StayQueryDto extends PaginationQueryDto {
  @ApiProperty({ example: '2026-12-20', description: 'YYYY-MM-DD, not in the past' })
  @Matches(DATE_ONLY, { message: 'checkIn must be a date in YYYY-MM-DD format' })
  checkIn!: string;

  @ApiProperty({ example: '2026-12-23', description: 'YYYY-MM-DD, after check-in' })
  @Matches(DATE_ONLY, { message: 'checkOut must be a date in YYYY-MM-DD format' })
  checkOut!: string;
}

/** GET /api/hotels/search  (HTL-11, HTL-12) */
export class SearchHotelsQueryDto extends StayQueryDto {
  @ApiProperty({ example: 'Cairo', description: 'City or country' })
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  destination!: string;

  @ApiProperty({ example: 2, minimum: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(40)
  guests!: number;

  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10)
  rooms: number = 1;

  @ApiPropertyOptional({ description: 'Min price per night (cheapest free room), inclusive' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  minPrice?: number;

  @ApiPropertyOptional({ description: 'Max price per night (cheapest free room), inclusive' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  maxPrice?: number;

  @ApiPropertyOptional({ minimum: 1, maximum: 5, description: 'Unrated hotels are excluded' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  @Max(5)
  minRating?: number;

  @ApiPropertyOptional({ enum: HOTEL_SORTS, default: 'price' })
  @IsOptional()
  @IsIn(HOTEL_SORTS)
  sortBy: (typeof HOTEL_SORTS)[number] = 'price';

  @ApiPropertyOptional({ enum: SORT_ORDERS, default: 'asc' })
  @IsOptional()
  @IsIn(SORT_ORDERS)
  order: (typeof SORT_ORDERS)[number] = 'asc';
}
