import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsOptional, Matches } from 'class-validator';

/** GEN-12: optional country filter for GET /api/cities. */
export class CitiesQueryDto {
  @ApiPropertyOptional({
    example: 'EG',
    description: 'Only cities in this country (ISO 3166-1 alpha-2)',
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @Matches(/^[A-Z]{2}$/, {
    message: 'countryCode must be a 2-letter country code',
  })
  countryCode?: string;
}
