import { Controller, Get } from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Public } from '../auth/decorators';
import { AirportResponseDto } from './dto/airport-response.dto';
import { ReferenceService } from './reference.service';

@ApiTags('Reference Data')
@Controller('airports')
export class ReferenceController {
  constructor(private readonly referenceService: ReferenceService) {}

  @Public()
  @Get()
  @ApiOperation({ summary: 'List the read-only airport reference data (FLT-02)' })
  @ApiOkResponse({
    description: 'Airports with IATA code, name, city, country, and IANA time zone',
    type: [AirportResponseDto],
  })
  async getAirports() {
    return this.referenceService.getAirports();
  }
}
