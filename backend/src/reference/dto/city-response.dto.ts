import { ApiProperty } from '@nestjs/swagger';

/** GEN-12: a seeded city. Hotel and itinerary DTOs take the city `name`. */
export class CityResponseDto {
  @ApiProperty({ example: 'cairo', description: 'Lowercase city slug' })
  cityId: string;

  @ApiProperty({ example: 'Cairo' })
  name: string;

  @ApiProperty({
    example: 'EG',
    description: 'ISO 3166-1 alpha-2 code of the city’s country',
  })
  countryCode: string;
}
