import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../auth/auth-user.interface';
import { CurrentUser } from '../auth/decorators';
import { ItineraryFlightsQueryDto } from './dto/itinerary-flights-query.dto';
import { ItineraryHotelsQueryDto } from './dto/itinerary-hotels-query.dto';
import { ItineraryContextService } from './itinerary-context.service';
import { ParseObjectIdPipe } from './pipes/parse-object-id.pipe';

@ApiTags('Itinerary travel context')
@Controller('itineraries')
export class ItineraryContextController {
  constructor(private readonly service: ItineraryContextService) {}

  @Get(':id/flights')
  @ApiOperation({
    summary: 'Flights for each move between cities of my itinerary (ITN-26)',
    description:
      'For every change of city between consecutive days, searches flights on the travel day using the existing flight search. Cities without a seeded airport return an empty list with a note.',
  })
  @ApiResponse({ status: 404, description: 'Not found, or not your itinerary' })
  flights(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseObjectIdPipe) id: string,
    @Query() query: ItineraryFlightsQueryDto,
  ) {
    return this.service.flightsContext(id, user.id, query);
  }

  @Get(':id/hotels')
  @ApiOperation({
    summary: 'Hotels for each stay of my itinerary (ITN-25)',
    description:
      'Groups consecutive days in the same city into a stay (check-in on the first day, check-out the day after the last) and runs the existing hotel search for each. Stays with no hotels or invalid dates return an empty list with a note.',
  })
  @ApiResponse({ status: 404, description: 'Not found, or not your itinerary' })
  hotels(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseObjectIdPipe) id: string,
    @Query() query: ItineraryHotelsQueryDto,
  ) {
    return this.service.hotelsContext(id, user.id, query);
  }
}