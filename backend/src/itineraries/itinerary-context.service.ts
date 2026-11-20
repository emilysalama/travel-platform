import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { SearchFlightsDto } from '../flights/dto/search-flights.dto';
import { FlightSortBy, SortOrder } from '../flights/enums/flight-sort.enum';
import { FlightsService } from '../flights/flights.service';
import { SearchHotelsQueryDto } from '../hotel-bookings/dto/search-hotels-query.dto';
import { HotelSearchService } from '../hotel-bookings/search/hotel-search.service';
import { Airport } from '../reference/schemas/airport.schema';
import { City } from '../reference/schemas/city.schema';
import { ItineraryFlightsQueryDto } from './dto/itinerary-flights-query.dto';
import { ItineraryHotelsQueryDto } from './dto/itinerary-hotels-query.dto';
import { ItinerariesService } from './itineraries.service';
import { ItineraryDay } from './schemas/itinerary-day.schema';
import { addDays, groupCities } from './utils/day-dates';

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const MAX_AIRPORTS_PER_CITY = 3;
const isoDate = (d: Date) => d.toISOString().slice(0, 10);

@Injectable()
export class ItineraryContextService {
  constructor(
    @InjectModel(ItineraryDay.name) private readonly dayModel: Model<ItineraryDay>,
    @InjectModel(City.name) private readonly cityModel: Model<City>,
    @InjectModel(Airport.name) private readonly airportModel: Model<Airport>,
    private readonly itineraries: ItinerariesService,
    private readonly flights: FlightsService,
    private readonly hotelSearch: HotelSearchService,
  ) {}

  /** Seeded city -> its airports. Empty if the city or its airports are not in the reference data. */
  private async airportsFor(cityName: string) {
    const city = await this.cityModel
      .findOne({ name: new RegExp(`^${escapeRegex(cityName)}$`, 'i') })
      .lean();
    if (!city) return [];
    return this.airportModel
      .find({ cityId: city.cityId })
      .select('iataCode name')
      .limit(MAX_AIRPORTS_PER_CITY)
      .lean();
  }

  /**
   * ITN-26: flights for every move between two different cities of the itinerary.
   * A leg's date is the date of the first day in the new city (the travel day).
   */
  async flightsContext(itineraryId: string, userId: string, query: ItineraryFlightsQueryDto) {
    const itinerary = await this.itineraries.getOwnedOrFail(itineraryId, userId);
    const days = await this.dayModel.find({ itinerary: itinerary._id }).sort({ order: 1 }).lean();

    const cache = new Map<string, Awaited<ReturnType<ItineraryContextService['airportsFor']>>>();
    const airports = async (city: string) => {
      const key = city.toLowerCase();
      if (!cache.has(key)) cache.set(key, await this.airportsFor(city));
      return cache.get(key)!;
    };

    const legs: any[] = [];
    for (let i = 1; i < days.length; i++) {
      const prev = days[i - 1];
      const day = days[i];
      if (prev.city.toLowerCase() === day.city.toLowerCase()) continue;

      const date = isoDate(addDays(itinerary.startDate, day.order - 1));
      const [fromAirports, toAirports] = await Promise.all([airports(prev.city), airports(day.city)]);
      const leg: any = {
        fromCity: prev.city,
        toCity: day.city,
        fromDay: prev.order,
        toDay: day.order,
        date,
        flights: [],
      };

      if (!fromAirports.length || !toAirports.length) {
        const missing = !fromAirports.length ? prev.city : day.city;
        leg.note = `No airport found for ${missing} in the reference data`;
        legs.push(leg);
        continue;
      }

      const errors: string[] = [];
      for (const from of fromAirports) {
        for (const to of toAirports) {
          if (from.iataCode === to.iataCode) continue;
          const dto = Object.assign(new SearchFlightsDto(), {
            departureAirport: from.iataCode,
            arrivalAirport: to.iataCode,
            departureDate: date,
            adults: query.adults ?? 1,
            children: query.children ?? 0,
            infants: query.infants ?? 0,
            cabinClass: query.cabinClass,
            sortBy: FlightSortBy.PRICE,
            sortOrder: SortOrder.ASC,
            page: 1,
          });
          try {
            const result: any = await this.flights.searchFlights(dto);
            leg.flights.push(...(result.data ?? []));
          } catch (e: any) {
            errors.push(e?.message ?? 'Flight search failed');
          }
        }
      }
      if (errors.length && !leg.flights.length) leg.note = errors[0];
      else if (!leg.flights.length) leg.note = 'No flights found for this date';
      legs.push(leg);
    }

    return { itineraryId: itinerary._id, startDate: itinerary.startDate, legs };
  }

  /**
   * ITN-25: hotels for every stay (a run of consecutive days in the same city).
   * Check-in is the first day of the stay and check-out is the day after the last one.
   */
  async hotelsContext(itineraryId: string, userId: string, query: ItineraryHotelsQueryDto) {
    const itinerary = await this.itineraries.getOwnedOrFail(itineraryId, userId);
    const days = await this.dayModel.find({ itinerary: itinerary._id }).sort({ order: 1 }).lean();
    const stayGroups = groupCities(days.map((d) => ({ city: d.city, dayNumber: d.order })));

    const stays: any[] = [];
    for (const group of stayGroups) {
      const checkIn = isoDate(addDays(itinerary.startDate, group.fromDay - 1));
      const checkOut = isoDate(addDays(itinerary.startDate, group.toDay));
      const stay: any = {
        city: group.city,
        fromDay: group.fromDay,
        toDay: group.toDay,
        checkIn,
        checkOut,
        nights: group.dayCount,
        hotels: [],
      };

      const dto = Object.assign(new SearchHotelsQueryDto(), {
        destination: group.city,
        checkIn,
        checkOut,
        guests: query.guests ?? 1,
        rooms: query.rooms ?? 1,
        sortBy: 'price',
        order: 'asc',
        page: 1,
      });

      try {
        const result = await this.hotelSearch.search(dto);
        stay.hotels = result.data;
        if (!stay.hotels.length) stay.note = 'No hotels with free rooms for these dates';
      } catch (e: any) {
        stay.note = e?.message ?? 'Hotel search failed';
      }
      stays.push(stay);
    }

    return { itineraryId: itinerary._id, startDate: itinerary.startDate, stays };
  }
}