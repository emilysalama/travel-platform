import { ApiProperty } from '@nestjs/swagger';

/** GEN-12: a seeded country. Hotel and itinerary DTOs take the country `name`. */
export class CountryResponseDto {
  @ApiProperty({ example: 'EG', description: 'ISO 3166-1 alpha-2 code' })
  code: string;

  @ApiProperty({ example: 'Egypt' })
  name: string;

  @ApiProperty({ example: 'EGP', description: 'ISO 4217 currency code' })
  currency: string;
}
