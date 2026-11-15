import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Public } from '../auth/decorators';
import { FlightsService } from './flights.service';
import { SearchFlightsDto } from './dto/search-flights.dto';
import { FlightDetailsResponseDto } from './dto/flight-response.dto';

@ApiTags('Flights')
@Controller('flights')
export class FlightsController {
  constructor(private readonly flightsService: FlightsService) {}

  @Public()
  @Get('search')
  @ApiOperation({
    summary: 'Search scheduled flights',
    description:
      'Search one-way or round-trip scheduled flights matching route, travel date, passenger count, cabin class, and price range with sorting and pagination (FLT-11, FLT-12, FLT-15).',
  })
  @ApiResponse({
    status: 200,
    description: 'List of matching flights with pagination metadata',
  })
  async search(@Query() query: SearchFlightsDto) {
    return this.flightsService.searchFlights(query);
  }

  @Public()
  @Get(':id')
  @ApiOperation({
    summary: 'Get flight details',
    description:
      'Retrieve detailed flight information including airline profile, cabin inventory, baggage allowance, and cancellation policy (FLT-17).',
  })
  @ApiResponse({
    status: 200,
    description: 'Detailed flight information',
    type: FlightDetailsResponseDto,
  })
  @ApiResponse({ status: 404, description: 'Flight not found' })
  async getDetails(@Param('id') id: string) {
    return this.flightsService.getFlightById(id);
  }
}
