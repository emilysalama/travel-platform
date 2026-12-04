import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsOptional, IsString, MaxLength } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class PublicSearchQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ description: 'Search in title and countries' })
  @IsOptional() @Transform(trim) @IsString() @MaxLength(100)
  q?: string;

  @ApiPropertyOptional({
    description: "Exact country name (case-insensitive); matches any of the itinerary's countries",
  })
  @IsOptional() @Transform(trim) @IsString() @MaxLength(100)
  country?: string;
}