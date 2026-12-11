
import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';

import { Airport, AirportDocument } from './schemas/airport.schema';
import { City, CityDocument } from './schemas/city.schema';
import { Country, CountryDocument } from './schemas/country.schema';
import {
  Attraction,
  AttractionDocument,
} from './schemas/attraction.schema';

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const exactName = (name: string) => new RegExp(`^${escapeRegex(name.trim())}$`, 'i');

/** 400 with a field error in the shared error shape. */
const fieldError = (field: string, message: string) =>
  new BadRequestException({ message, errors: [{ field, message }] });

@Injectable()
export class ReferenceService {
  constructor(
    @InjectModel(Airport.name)
    private readonly airportModel: Model<AirportDocument>,

    @InjectModel(City.name)
    private readonly cityModel: Model<CityDocument>,

    @InjectModel(Country.name)
    private readonly countryModel: Model<CountryDocument>,

    @InjectModel(Attraction.name)
    private readonly attractionModel: Model<AttractionDocument>,
  ) {}

  async getAirports() {
    const airports = await this.airportModel
      .find()
      .sort({ iataCode: 1 })
      .lean()
      .exec();

    const cityIds = [...new Set(airports.map((airport) => airport.cityId))];
    const countryCodes = [
      ...new Set(airports.map((airport) => airport.countryCode)),
    ];
    const [cities, countries] = await Promise.all([
      this.cityModel
        .find({ cityId: { $in: cityIds } })
        .lean()
        .exec(),
      this.countryModel
        .find({ code: { $in: countryCodes } })
        .lean()
        .exec(),
    ]);
    const cityNames = new Map(cities.map((city) => [city.cityId, city.name]));
    const countryNames = new Map(
      countries.map((country) => [country.code, country.name]),
    );

    return airports.map((airport) => ({
      iataCode: airport.iataCode,
      name: airport.name,
      city: cityNames.get(airport.cityId) ?? airport.cityId,
      country: countryNames.get(airport.countryCode) ?? airport.countryCode,
      timeZone: airport.timeZone,
    }));
  }

  async getAirportByCode(iataCode: string) {
    return this.airportModel
      .findOne({ iataCode: iataCode.toUpperCase() })
      .lean()
      .exec();
  }

  /** GEN-12: seeded cities sorted by name, optionally only one country's (ISO alpha-2). */
  async getCities(countryCode?: string) {
    return this.cityModel
      .find(countryCode ? { countryCode } : {})
      .select('-_id cityId name countryCode')
      .sort({ name: 1 })
      .lean()
      .exec();
  }

  /** GEN-12: seeded countries sorted by name, with their currency code. */
  async getCountries() {
    return this.countryModel
      .find()
      .select('-_id code name currency')
      .sort({ name: 1 })
      .lean()
      .exec();
  }

  async getCurrencies(): Promise<string[]> {
    const currencies = await this.countryModel.distinct('currency').exec();

    return currencies.sort();
  }
  async getAttractions() {
    return this.attractionModel
      .find()
      .sort({ name: 1 })
      .lean()
      .exec();
  }

  /**
   * GEN-12 / ITN-01 / HTL-01: an official country by name (case-insensitive).
   * Returns the official spelling, or answers 400 on `field`.
   */
  async requireCountry(name: string, field = 'country') {
    const country = await this.countryModel
      .findOne({ name: exactName(name) })
      .select('-_id code name currency')
      .lean()
      .exec();
    if (!country) {
      throw fieldError(field, `"${name.trim()}" is not in the official country list`);
    }
    return country;
  }

  /**
   * GEN-12 / ITN-05 / HTL-01: an official city by name (case-insensitive),
   * optionally within one country. Returns the official spelling, or 400 on `field`.
   */
  async requireCity(name: string, field = 'city', countryCode?: string) {
    const city = await this.cityModel
      .findOne({ name: exactName(name), ...(countryCode ? { countryCode } : {}) })
      .select('-_id cityId name countryCode')
      .lean()
      .exec();
    if (!city) {
      throw fieldError(
        field,
        countryCode
          ? `"${name.trim()}" is not an official city of the selected country`
          : `"${name.trim()}" is not in the official city list`,
      );
    }
    return city;
  }
}
