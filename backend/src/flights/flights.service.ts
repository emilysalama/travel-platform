import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Airline, AirlineDocument } from '../airlines/schemas/airline.schema';
import { Airport, AirportDocument } from '../reference/schemas/airport.schema';
import { ProviderType } from '../common/enums';
import type { AuthUser } from '../auth/auth-user.interface';
import { assertModeratorOf } from '../auth/ownership';
import { Flight, FlightDocument } from './schemas/flight.schema';
import { CreateFlightDto } from './dto/create-flight.dto';
import { SearchFlightsDto } from './dto/search-flights.dto';
import {
  FlightDetailsResponseDto,
  RoundTripSearchResponseDto,
} from './dto/flight-response.dto';
import { Paginated, buildPage } from '../common/utils/paginate';
import { PAGE_SIZE } from '../common/constants';
import { FlightStatus } from '../common/enums';
import { FlightSortBy, SortOrder } from './enums/flight-sort.enum';
import { localAirportTimeToUtc } from './utils/local-time';
import { SetFlightCabinsDto } from './dto/set-flight-cabins.dto';
import { SetFlightCancellationPolicyDto } from './dto/set-flight-cancellation-policy.dto';
import { SetFlightBaggagePolicyDto } from './dto/set-flight-baggage-policy.dto';
import { ListAirlineFlightsQueryDto } from './dto/list-airline-flights-query.dto';
import { AirlineFlightListItemDto } from './dto/airline-flight-list-response.dto';

function formatInTimeZone(date: Date, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    })
      .format(date)
      .replace(',', '');
  } catch {
    return date.toISOString().substring(0, 16).replace('T', ' ');
  }
}

function formatDuration(departure: Date, arrival: Date): string {
  const diffMs = arrival.getTime() - departure.getTime();
  const totalMinutes = Math.floor(diffMs / (1000 * 60));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${hours}h ${minutes}m`;
}

@Injectable()
export class FlightsService {
  constructor(
    @InjectModel(Airline.name)
    private readonly airlineModel: Model<AirlineDocument>,

    @InjectModel(Airport.name)
    private readonly airportModel: Model<AirportDocument>,
    @InjectModel(Flight.name)
    private readonly flightModel: Model<FlightDocument>,
  ) {}

  /** FLT-03: create a flight for the airline assigned to the moderator. */
  async createFlight(dto: CreateFlightDto, user: AuthUser) {
    const airlineId = user.providerId;
    assertModeratorOf(user, ProviderType.AIRLINE, airlineId);

    if (dto.departureAirport === dto.arrivalAirport) {
      throw new BadRequestException(
        'Departure and arrival airports must be different',
      );
    }

    const airline = await this.airlineModel.findById(airlineId).lean().exec();
    if (!airline) throw new NotFoundException('Assigned airline not found');

    const [departureAirport, arrivalAirport] = await Promise.all([
      this.airportModel
        .findOne({ iataCode: dto.departureAirport })
        .lean()
        .exec(),
      this.airportModel
        .findOne({ iataCode: dto.arrivalAirport })
        .lean()
        .exec(),
    ]);

    if (!departureAirport) {
      throw new BadRequestException(
        `Departure airport '${dto.departureAirport}' is not in the airport reference list`,
      );
    }
    if (!arrivalAirport) {
      throw new BadRequestException(
        `Arrival airport '${dto.arrivalAirport}' is not in the airport reference list`,
      );
    }

    const departureTimeUtc = localAirportTimeToUtc(
      dto.departureLocalDateTime,
      departureAirport.timeZone,
    );
    const arrivalTimeUtc = localAirportTimeToUtc(
      dto.arrivalLocalDateTime,
      arrivalAirport.timeZone,
    );

    if (arrivalTimeUtc <= departureTimeUtc) {
      throw new BadRequestException(
        'Arrival time must be after departure time in UTC',
      );
    }
    if (departureTimeUtc.getTime() <= Date.now()) {
      throw new BadRequestException('Departure time must be in the future');
    }

    const flightNumber = dto.flightNumber.trim().toUpperCase();
    const departureLocalDate = dto.departureLocalDateTime.slice(0, 10);
    const duplicate = await this.flightModel
      .findOne({
        airlineId: airline._id,
        flightNumber,
        departureLocalDate,
      })
      .select('_id')
      .lean()
      .exec();
    if (duplicate) {
      throw new ConflictException(
        'This flight number is already scheduled for this airline on that local departure date',
      );
    }

    try {
      const flight = await this.flightModel.create({
        flightNumber,
        airlineId: airline._id,
        airlineName: airline.name,
        airlineLogo: airline.logo,
        departureAirport: departureAirport.iataCode,
        arrivalAirport: arrivalAirport.iataCode,
        departureTimeUtc,
        departureLocalDate,
        arrivalTimeUtc,
      });
      return flight.toObject();
    } catch (error) {
      if (this.isDuplicateFlight(error)) {
        throw new ConflictException(
          'This flight number is already scheduled for this airline on that local departure date',
        );
      }
      throw error;
    }
  }

  /** FLT-04: define initial cabin inventory for the owning airline. */
  async configureFlightCabins(
    flightId: string,
    dto: SetFlightCabinsDto,
    user: AuthUser,
  ) {
    if (!Types.ObjectId.isValid(flightId)) {
      throw new BadRequestException('Invalid flight ID');
    }

    const flight = await this.flightModel.findById(flightId).exec();
    if (!flight) throw new NotFoundException('Flight not found');

    assertModeratorOf(user, ProviderType.AIRLINE, flight.airlineId);

    if (!Array.isArray(dto.cabins)) {
      throw new BadRequestException('cabins must be an array');
    }
    const requestedClasses = new Set(
      dto.cabins.map((cabin) => cabin.cabinClass),
    );
    if (requestedClasses.size !== dto.cabins.length) {
      throw new BadRequestException(
        'A cabin category can appear only once per flight',
      );
    }

    const currentCabins = flight.cabins ?? [];
    if (currentCabins.length > 0) {
      throw new ConflictException(
        'Cabin inventory has already been configured',
      );
    }

    const cabins = dto.cabins.map((cabin) => {
      return {
        cabinClass: cabin.cabinClass,
        price: cabin.price,
        totalSeats: cabin.totalSeats,
        availableSeats: cabin.totalSeats,
        freeBaggageCount: cabin.freeBaggageCount,
        baggageMaxWeightKg: cabin.baggageMaxWeightKg,
      };
    });

    // Configure only while the array is still empty. This compare-and-set
    // prevents a concurrent inventory write from being overwritten.
    const updated = await this.flightModel
      .findOneAndUpdate(
        {
          _id: flight._id,
          airlineId: flight.airlineId,
          cabins: { $eq: [] },
        },
        { $set: { cabins } },
        { new: true, runValidators: true },
      )
      .exec();
    if (!updated) {
      throw new ConflictException(
        'Cabin inventory changed concurrently; reload the flight and retry',
      );
    }

    return updated.toObject();
  }

  /** FLT-09: set the cancellation refund tiers consumed by the booking flow. */
  async setFlightCancellationPolicy(
    flightId: string,
    dto: SetFlightCancellationPolicyDto,
    user: AuthUser,
  ) {
    const asOf = new Date();
    const flight = await this.getScheduledFlightForModerator(
      flightId,
      user,
      asOf,
    );
    const tiers = dto.cancellationPolicy;
    if (!Array.isArray(tiers)) {
      throw new BadRequestException('cancellationPolicy must be an array');
    }
    if (
      new Set(tiers.map((tier) => tier.daysBeforeDeparture)).size !==
      tiers.length
    ) {
      throw new BadRequestException('Cancellation thresholds must be unique');
    }

    const updated = await this.updateScheduledFlight(flight, {
      cancellationPolicy: tiers.map((tier) => ({
        daysBeforeDeparture: tier.daysBeforeDeparture,
        refundPercentage: tier.refundPercentage,
      })),
    });
    return updated.toObject();
  }

  private async getScheduledFlightForModerator(
    flightId: string,
    user: AuthUser,
    asOf: Date,
  ): Promise<FlightDocument> {
    if (!Types.ObjectId.isValid(flightId)) {
      throw new BadRequestException('Invalid flight ID');
    }
    const flight = await this.flightModel.findById(flightId).exec();
    if (!flight) throw new NotFoundException('Flight not found');

    assertModeratorOf(user, ProviderType.AIRLINE, flight.airlineId);
    if (
      flight.status !== FlightStatus.SCHEDULED ||
      flight.departureTimeUtc <= asOf
    ) {
      throw new BadRequestException(
        'Only future Scheduled flights are editable',
      );
    }
    return flight;
  }

  private async updateScheduledFlight(
    flight: FlightDocument,
    changes: Record<string, unknown>,
  ): Promise<FlightDocument> {
    // Recheck departure time immediately before issuing the atomic write.
    const updateTime = new Date();
    const updated = await this.flightModel
      .findOneAndUpdate(
        {
          _id: flight._id,
          airlineId: flight.airlineId,
          status: FlightStatus.SCHEDULED,
          departureTimeUtc: { $gt: updateTime },
        },
        { $set: changes },
        { new: true, runValidators: true },
      )
      .exec();
    if (!updated) {
      throw new BadRequestException(
        'Only future Scheduled flights are editable',
      );
    }
    return updated;
  }

  /** FLT-08: update the owning airline's extra-baggage policy. */
  async updateFlightBaggagePolicy(
    flightId: string,
    dto: SetFlightBaggagePolicyDto,
    user: AuthUser,
  ) {
    if (!Types.ObjectId.isValid(flightId)) {
      throw new BadRequestException('Invalid flight ID');
    }

    const flight = await this.flightModel.findById(flightId).exec();
    if (!flight) throw new NotFoundException('Flight not found');

    assertModeratorOf(user, ProviderType.AIRLINE, flight.airlineId);
    const updated = await this.flightModel
      .findOneAndUpdate(
        { _id: flight._id, airlineId: flight.airlineId },
        {
          $set: {
            extraBagPrice: dto.extraBagPrice,
            maxExtraBagsPerPassenger: dto.maxExtraBagsPerPassenger,
          },
        },
        { new: true, runValidators: true },
      )
      .exec();
    if (!updated) throw new NotFoundException('Flight not found');

    return updated.toObject();
  }

  /**
   * FLT-03 / FLT-30: the logged-in airline moderator's own flights, one status at a time.
   * Scheduled flights come soonest departure first; Departed and Cancelled flights newest first.
   * Airports are resolved like getFlightById, so each item carries local times (GEN-06).
   */
  async listAirlineFlights(
    user: AuthUser,
    query: ListAirlineFlightsQueryDto,
  ): Promise<Paginated<AirlineFlightListItemDto>> {
    const airlineId = user.providerId;
    assertModeratorOf(user, ProviderType.AIRLINE, airlineId);

    const status = query.status ?? FlightStatus.SCHEDULED;
    const page = query.page ?? 1;
    const filter = { airlineId: new Types.ObjectId(airlineId), status };
    const direction = status === FlightStatus.SCHEDULED ? 1 : -1;

    const [flights, total] = await Promise.all([
      this.flightModel
        .find(filter)
        .select(
          'flightNumber departureAirport arrivalAirport departureTimeUtc arrivalTimeUtc status cabins',
        )
        .sort({ departureTimeUtc: direction, _id: 1 })
        .skip((page - 1) * PAGE_SIZE)
        .limit(PAGE_SIZE)
        .lean()
        .exec(),
      this.flightModel.countDocuments(filter).exec(),
    ]);

    const codes = [
      ...new Set(
        flights.flatMap((flight) => [flight.departureAirport, flight.arrivalAirport]),
      ),
    ];
    const airports = codes.length
      ? await this.airportModel
          .find({ iataCode: { $in: codes } })
          .select('iataCode name timeZone')
          .lean()
          .exec()
      : [];
    const byCode = new Map(airports.map((airport) => [airport.iataCode, airport]));
    // Same fallback as getFlightById when an airport is missing from the reference data.
    const airportOf = (code: string) =>
      byCode.get(code) ?? { iataCode: code, name: code, timeZone: 'UTC' };

    const data = flights.map((flight): AirlineFlightListItemDto => {
      const departure = airportOf(flight.departureAirport);
      const arrival = airportOf(flight.arrivalAirport);
      return {
        id: flight._id.toString(),
        flightNumber: flight.flightNumber,
        departureAirport: flight.departureAirport,
        departureAirportName: departure.name,
        arrivalAirport: flight.arrivalAirport,
        arrivalAirportName: arrival.name,
        departureTimeUtc: flight.departureTimeUtc,
        departureTimeLocal: formatInTimeZone(flight.departureTimeUtc, departure.timeZone),
        arrivalTimeUtc: flight.arrivalTimeUtc,
        arrivalTimeLocal: formatInTimeZone(flight.arrivalTimeUtc, arrival.timeZone),
        duration: formatDuration(flight.departureTimeUtc, flight.arrivalTimeUtc),
        status: flight.status,
        cabins: (flight.cabins ?? []).map((cabin) => ({
          cabinClass: cabin.cabinClass,
          totalSeats: cabin.totalSeats,
          availableSeats: cabin.availableSeats,
        })),
      };
    });

    return buildPage(data, total, page);
  }

  private isDuplicateFlight(error: unknown): boolean {
    return (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      (error as { code?: number }).code === 11000
    );
  }

  /** FLT-30: persist Departed for flights whose UTC departure time has passed. */
  async markFlightsDeparted(): Promise<number> {
    const result = await this.flightModel
      .updateMany(
        {
          status: FlightStatus.SCHEDULED,
          departureTimeUtc: { $lte: new Date() },
        },
        { $set: { status: FlightStatus.DEPARTED } },
      )
      .exec();
    return result.modifiedCount;
  }

  /**
   * FLT-11, FLT-12, FLT-15: Search scheduled flights with one-way and round-trip support,
   * passenger seat availability, pricing, filters, sorting, and pagination.
   * FLT-02: Accept only airports from the predefined airports list.
   */
  async searchFlights(
    query: SearchFlightsDto,
  ): Promise<Paginated<FlightDetailsResponseDto> | RoundTripSearchResponseDto> {
    const searchTime = new Date();
    const depAirportCode = query.departureAirport.toUpperCase();
    const arrAirportCode = query.arrivalAirport.toUpperCase();

    // FLT-02: Validate both airports exist in reference data
    const [depAirport, arrAirport] = await Promise.all([
      this.airportModel.findOne({ iataCode: depAirportCode }).lean().exec(),
      this.airportModel.findOne({ iataCode: arrAirportCode }).lean().exec(),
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

    const requiredSeats = (query.adults || 1) + (query.children || 0);

    const outboundPaginated = await this.searchOneWay(
      depAirport,
      arrAirport,
      query.departureDate,
      requiredSeats,
      query,
      searchTime,
    );

    // FLT-12: Round-trip search returning outbound and return options
    if (query.returnDate) {
      const returnPaginated = await this.searchOneWay(
        arrAirport,
        depAirport,
        query.returnDate,
        requiredSeats,
        query,
        searchTime,
      );

      return {
        outbound: outboundPaginated,
        returnFlights: returnPaginated,
      };
    }

    return outboundPaginated;
  }

  private async searchOneWay(
    originAirport: Airport,
    destAirport: Airport,
    localDateStr: string,
    requiredSeats: number,
    query: SearchFlightsDto,
    searchTime: Date,
  ): Promise<Paginated<FlightDetailsResponseDto>> {
    // Broad UTC search window (-14h to +26h) to leverage departureTimeUtc index
    const dateStartUtc = new Date(`${localDateStr}T00:00:00Z`);
    dateStartUtc.setHours(dateStartUtc.getHours() - 14);

    const dateEndUtc = new Date(`${localDateStr}T23:59:59.999Z`);
    dateEndUtc.setHours(dateEndUtc.getHours() + 14);

    const mongoFilter: Record<string, any> = {
      departureAirport: originAirport.iataCode,
      arrivalAirport: destAirport.iataCode,
      status: FlightStatus.SCHEDULED,
      departureTimeUtc: {
        $gte: dateStartUtc,
        $lte: dateEndUtc,
        $gt: searchTime,
      },
    };

    // ACC-15: flights of deactivated airlines are hidden from search.
    const inactiveAirlines = await this.airlineModel
      .find({ isActive: false })
      .select('_id')
      .lean()
      .exec();
    if (inactiveAirlines.length > 0) {
      mongoFilter.airlineId = { $nin: inactiveAirlines.map((a) => a._id) };
    }

    const flights = await this.flightModel.find(mongoFilter).lean().exec();

    // Filter by exact departure date in origin airport's local timezone (GEN-06, FLT-11)
    const matchingDateFlights = flights.filter((flight) => {
      const localDeparture = formatInTimeZone(flight.departureTimeUtc, originAirport.timeZone);
      return localDeparture.startsWith(localDateStr);
    });

    // Filter by available seats and cabin class (FLT-11, FLT-12) & price range (FLT-15)
    const filteredFlights: { flight: any; minCabinPrice: number }[] = [];

    for (const flight of matchingDateFlights) {
      const validCabins = flight.cabins.filter((c) => {
        if (query.cabinClass && c.cabinClass !== query.cabinClass) return false;
        if (c.availableSeats < requiredSeats) return false;
        if (query.minPrice !== undefined && c.price < query.minPrice) return false;
        if (query.maxPrice !== undefined && c.price > query.maxPrice) return false;
        return true;
      });

      if (validCabins.length > 0) {
        const minCabinPrice = Math.min(...validCabins.map((c) => c.price));
        filteredFlights.push({ flight, minCabinPrice });
      }
    }

    // Sort results (FLT-15)
    const sortField = query.sortBy || FlightSortBy.PRICE;
    const isAsc = (query.sortOrder || SortOrder.ASC) === SortOrder.ASC;

    filteredFlights.sort((a, b) => {
      let comparison = 0;
      if (sortField === FlightSortBy.PRICE) {
        comparison = a.minCabinPrice - b.minCabinPrice;
      } else if (sortField === FlightSortBy.DURATION) {
        const durA = new Date(a.flight.arrivalTimeUtc).getTime() - new Date(a.flight.departureTimeUtc).getTime();
        const durB = new Date(b.flight.arrivalTimeUtc).getTime() - new Date(b.flight.departureTimeUtc).getTime();
        comparison = durA - durB;
      } else if (sortField === FlightSortBy.DEPARTURE_TIME) {
        comparison = new Date(a.flight.departureTimeUtc).getTime() - new Date(b.flight.departureTimeUtc).getTime();
      }
      return isAsc ? comparison : -comparison;
    });

    const total = filteredFlights.length;
    const page = query.page || 1;
    const pageSlice = filteredFlights.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

    const data: FlightDetailsResponseDto[] = pageSlice.map(({ flight }) =>
      this.mapToResponse(flight, originAirport, destAirport),
    );

    return buildPage(data, total, page);
  }

  /**
   * FLT-17: Retrieve flight details with cabin categories, pricing, baggage rules,
   * and the airline cancellation policy.
   */
  async getFlightById(id: string): Promise<FlightDetailsResponseDto> {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('Invalid flight ID');
    }

    const flight = await this.flightModel.findById(id).lean().exec();
    if (!flight) {
      throw new NotFoundException(`Flight with ID ${id} not found`);
    }

    const [depAirport, arrAirport] = await Promise.all([
      this.airportModel.findOne({ iataCode: flight.departureAirport }).lean().exec(),
      this.airportModel.findOne({ iataCode: flight.arrivalAirport }).lean().exec(),
    ]);

    return this.mapToResponse(
      flight,
      depAirport || { iataCode: flight.departureAirport, name: flight.departureAirport, timeZone: 'UTC' } as any,
      arrAirport || { iataCode: flight.arrivalAirport, name: flight.arrivalAirport, timeZone: 'UTC' } as any,
    );
  }

  private mapToResponse(
    flight: any,
    depAirport: Airport,
    arrAirport: Airport,
  ): FlightDetailsResponseDto {
    const depTimeLocal = formatInTimeZone(flight.departureTimeUtc, depAirport.timeZone);
    const arrTimeLocal = formatInTimeZone(flight.arrivalTimeUtc, arrAirport.timeZone);
    const duration = formatDuration(flight.departureTimeUtc, flight.arrivalTimeUtc);

    return {
      id: flight._id.toString(),
      flightNumber: flight.flightNumber,
      airlineName: flight.airlineName,
      airlineLogo: flight.airlineLogo,
      departureAirport: flight.departureAirport,
      departureAirportName: depAirport.name,
      arrivalAirport: flight.arrivalAirport,
      arrivalAirportName: arrAirport.name,
      departureTimeUtc: flight.departureTimeUtc,
      departureTimeLocal: depTimeLocal,
      arrivalTimeUtc: flight.arrivalTimeUtc,
      arrivalTimeLocal: arrTimeLocal,
      duration,
      status: flight.status,
      cabins: (flight.cabins || []).map((c: any) => ({
        cabinClass: c.cabinClass,
        price: c.price,
        totalSeats: c.totalSeats,
        availableSeats: c.availableSeats,
        freeBaggageCount: c.freeBaggageCount,
        baggageMaxWeightKg: c.baggageMaxWeightKg,
      })),
      extraBagPrice: flight.extraBagPrice || 0,
      maxExtraBagsPerPassenger: flight.maxExtraBagsPerPassenger || 0,
      cancellationPolicy: (flight.cancellationPolicy || []).map((p: any) => ({
        daysBeforeDeparture: p.daysBeforeDeparture,
        refundPercentage: p.refundPercentage,
      })),
    };
  }
}
