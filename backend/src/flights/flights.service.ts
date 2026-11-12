import { Injectable, NotFoundException } from '@nestjs/common';
import { SearchFlightsDto } from './dto/search-flights.dto';
import { FlightDetailsResponseDto } from './dto/flight-response.dto';
import { Paginated, buildPage } from '../common/utils/paginate';

@Injectable()
export class FlightsService {
  /**
   * FLT-11, FLT-12, FLT-15: Search scheduled flights with one-way and round-trip support,
   * passenger seat availability, pricing, filters, sorting, and pagination.
   */
  async searchFlights(query: SearchFlightsDto): Promise<Paginated<FlightDetailsResponseDto>> {
    // When Member 2 merges the Flight schema, this connects directly to the Mongoose query.
    return buildPage([], 0, query.page);
  }

  /**
   * FLT-17: Retrieve flight details with cabin categories, pricing, baggage rules,
   * and the airline cancellation policy.
   */
  async getFlightById(id: string): Promise<FlightDetailsResponseDto> {
    // Member 2's Flight schema integration point
    throw new NotFoundException(`Flight with ID ${id} not found`);
  }
}
