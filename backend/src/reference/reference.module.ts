import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { Airport, AirportSchema } from './schemas/airport.schema';
import { City, CitySchema } from './schemas/city.schema';
import { Country, CountrySchema } from './schemas/country.schema';

import { Attraction, AttractionSchema } from './schemas/attraction.schema';

import { ReferenceService } from './reference.service';
import { ReferenceController } from './reference.controller';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Airport.name, schema: AirportSchema },
      { name: City.name, schema: CitySchema },
      { name: Country.name, schema: CountrySchema },
      { name: Attraction.name, schema: AttractionSchema },
    ]),
  ],
  controllers: [ReferenceController],
  providers: [ReferenceService],
  exports: [MongooseModule, ReferenceService],
})
export class ReferenceModule {}