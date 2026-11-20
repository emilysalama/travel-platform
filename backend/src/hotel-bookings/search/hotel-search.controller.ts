import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Public } from '../../auth/decorators';
import { SearchHotelsQueryDto, StayQueryDto } from '../dto/search-hotels-query.dto';
import { HotelSearchService } from './hotel-search.service';

@ApiTags('Hotel Search')
@Controller('hotels')
export class HotelSearchController {
  constructor(private readonly search: HotelSearchService) {}

  @Public()
  @Get('search')
  @ApiOperation({
    summary: 'Search hotels',
    description:
      'Active hotels in a city or country with enough free rooms for the whole stay. Filter by price per night (cheapest free room) and minimum rating; sort by price or rating; 10 per page (HTL-11, HTL-12).',
  })
  @ApiResponse({ status: 400, description: 'Invalid dates, guests or filters' })
  searchHotels(@Query() query: SearchHotelsQueryDto) {
    return this.search.search(query);
  }

  @Public()
  @Get(':id/rooms/available')
  @ApiOperation({
    summary: "A hotel's free rooms for the searched dates",
    description:
      'Rooms free for the whole stay with type, beds, max occupancy, price per night and total stay price (HTL-15).',
  })
  @ApiResponse({ status: 404, description: 'Hotel not found or not available' })
  availableRooms(@Param('id') id: string, @Query() query: StayQueryDto) {
    return this.search.availableRooms(id, query);
  }
}