import { Controller, Get, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Public } from '../auth/decorators';
import { AirportResponseDto } from './dto/airport-response.dto';
import { CitiesQueryDto } from './dto/cities-query.dto';
import { CityResponseDto } from './dto/city-response.dto';
import { CountryResponseDto } from './dto/country-response.dto';
import { ReferenceService } from './reference.service';

// Read-only reference data (GEN-12). Every route is public: the lists are the same for everyone
// and never change at runtime.
@ApiTags('Reference Data')
@Controller()
export class ReferenceController {
  constructor(private readonly referenceService: ReferenceService) {}

  @Public()
  @Get('airports')
  @ApiOperation({
    summary: 'List the read-only airport reference data (FLT-02)',
  })
  @ApiOkResponse({
    description:
      'Airports with IATA code, name, city, country, and IANA time zone',
    type: [AirportResponseDto],
  })
  async getAirports() {
    return this.referenceService.getAirports();
  }

  @Public()
  @Get('countries')
  @ApiOperation({
    summary: 'List the seeded countries with their currency (GEN-12)',
  })
  @ApiOkResponse({
    description: 'Countries sorted by name',
    type: [CountryResponseDto],
  })
  async getCountries() {
    return this.referenceService.getCountries();
  }

  @Public()
  @Get('cities')
  @ApiOperation({
    summary: 'List the seeded cities, optionally for one country (GEN-12)',
  })
  @ApiOkResponse({
    description: 'Cities sorted by name',
    type: [CityResponseDto],
  })
  @ApiBadRequestResponse({
    description: 'countryCode is not a 2-letter country code',
  })
  async getCities(@Query() query: CitiesQueryDto) {
    return this.referenceService.getCities(query.countryCode);
  }

  @Public()
  @Get('currencies')
  @ApiOperation({ summary: 'List the supported currency codes (GEN-12)' })
  @ApiOkResponse({
    description: 'Distinct ISO 4217 codes of the seeded countries, sorted',
    schema: { type: 'array', items: { type: 'string', example: 'EGP' } },
  })
  async getCurrencies(): Promise<string[]> {
    return this.referenceService.getCurrencies();
  }
}
