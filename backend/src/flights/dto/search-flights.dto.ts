import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsISO8601,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Length,
  Min,
} from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';
import { CabinClass } from '../enums/cabin-class.enum';
import { FlightSortBy, SortOrder } from '../enums/flight-sort.enum';
import {
  IsGreaterThanOrEqualToField,
  IsNotEqualTo,
} from '../validators/flight-search.validator';

export class SearchFlightsDto extends PaginationQueryDto {
  @ApiProperty({ description: 'Departure airport 3-letter IATA code', example: 'CAI' })
  @IsNotEmpty()
  @IsString()
  @Length(3, 3)
  departureAirport: string;

  @ApiProperty({ description: 'Arrival airport 3-letter IATA code', example: 'LHR' })
  @IsNotEmpty()
  @IsString()
  @Length(3, 3)
  @IsNotEqualTo('departureAirport', {
    message: 'arrivalAirport must be different from departureAirport',
  })
  arrivalAirport: string;

  @ApiProperty({
    description: 'Departure date in local airport time (YYYY-MM-DD)',
    example: '2026-12-01',
  })
  @IsNotEmpty()
  @IsISO8601({ strict: false })
  departureDate: string;

  @ApiPropertyOptional({
    description: 'Return date for round-trip search in local airport time (YYYY-MM-DD)',
    example: '2026-12-10',
  })
  @IsOptional()
  @IsISO8601({ strict: false })
  returnDate?: string;

  @ApiPropertyOptional({ description: 'Number of adult passengers (age 12+)', default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  adults: number = 1;

  @ApiPropertyOptional({ description: 'Number of child passengers (age 2-11)', default: 0, minimum: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  children: number = 0;

  @ApiPropertyOptional({
    description: 'Number of infant passengers (age <2, max 1 per adult, 0 seats occupied)',
    default: 0,
    minimum: 0,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  infants: number = 0;

  @ApiPropertyOptional({
    enum: CabinClass,
    description: 'Filter by cabin class',
    example: CabinClass.ECONOMY,
  })
  @IsOptional()
  @IsEnum(CabinClass)
  cabinClass?: CabinClass;

  @ApiPropertyOptional({ description: 'Minimum price filter', minimum: 0, example: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  minPrice?: number;

  @ApiPropertyOptional({ description: 'Maximum price filter', minimum: 0, example: 1500 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @IsGreaterThanOrEqualToField('minPrice', {
    message: 'maxPrice must be greater than or equal to minPrice',
  })
  maxPrice?: number;

  @ApiPropertyOptional({
    enum: FlightSortBy,
    default: FlightSortBy.PRICE,
    description: 'Sort field',
  })
  @IsOptional()
  @IsEnum(FlightSortBy)
  sortBy: FlightSortBy = FlightSortBy.PRICE;

  @ApiPropertyOptional({
    enum: SortOrder,
    default: SortOrder.ASC,
    description: 'Sort direction',
  })
  @IsOptional()
  @IsEnum(SortOrder)
  sortOrder: SortOrder = SortOrder.ASC;
}
