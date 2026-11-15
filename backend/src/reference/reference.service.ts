
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';

import { Airport, AirportDocument } from './schemas/airport.schema';
import { City, CityDocument } from './schemas/city.schema';
import { Country, CountryDocument } from './schemas/country.schema';
import {
  Attraction,
  AttractionDocument,
} from './schemas/attraction.schema';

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
    return this.airportModel.find().sort({ iataCode: 1 }).lean().exec();
  }

  async getAirportByCode(iataCode: string) {
    return this.airportModel
      .findOne({ iataCode: iataCode.toUpperCase() })
      .lean()
      .exec();
  }

  async getCities() {
    return this.cityModel.find().sort({ name: 1 }).lean().exec();
  }

  async getCountries() {
    return this.countryModel.find().sort({ name: 1 }).lean().exec();
  }

  async getCurrencies(): Promise<string[]> {
  const currencies = await this.countryModel
    .distinct('currency')
    .exec();

  return currencies.sort();
}
  async getAttractions() {
    return this.attractionModel
      .find()
      .sort({ name: 1 })
      .lean()
      .exec();
  }
}
