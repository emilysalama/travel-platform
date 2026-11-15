import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Airport, AirportDocument } from '../reference/schemas/airport.schema';
import { SearchFlightsDto } from './dto/search-flights.dto';
import { FlightDetailsResponseDto } from './dto/flight-response.dto';
import { Paginated, buildPage } from '../common/utils/paginate';

@Injectable()
export class FlightsService {
  constructor(
    @InjectModel(Airport.name)
    private readonly airportModel: Model<AirportDocument>,
  ) {}

  /**
   * FLT-11, FLT-12, FLT-15: Search scheduled flights with one-way and round-trip support,
   * passenger seat availability, pricing, filters, sorting, and pagination.
   * FLT-02: Accept only airports from the predefined airports list.
   */
  async searchFlights(query: SearchFlightsDto): Promise<Paginated<FlightDetailsResponseDto>> {
    const [depAirport, arrAirport] = await Promise.all([
      this.airportModel.findOne({ iataCode: query.departureAirport.toUpperCase() }).lean().exec(),
      this.airportModel.findOne({ iataCode: query.arrivalAirport.toUpperCase() }).lean().exec(),
    ]);

    if (!depAirport) {
      throw new BadRequestException(
        `Departure airport '${query.departureAirport}' does not exist in the airports list`,
      );
    }
    if (!arrAirport) {
      throw new BadRequestException(
        `Arrival airport '${query.arrivalAirport}' does not exist in the airports list`,
      );
    }

    // When Member 2 merges the Flight schema, the live flight query connects here.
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
