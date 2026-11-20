import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ReferenceModule } from '../reference/reference.module';
import { UsersModule } from '../users/users.module';
import { UploadsModule } from '../uploads/uploads.module';
import { ExchangeRatesModule } from '../exchange-rates/exchange-rates.module';
import { FlightsModule } from '../flights/flights.module';
import { HotelBookingsModule } from '../hotel-bookings/hotel-bookings.module';
import { Airport, AirportSchema } from '../reference/schemas/airport.schema';
import { City, CitySchema } from '../reference/schemas/city.schema';
import { ActivitiesController } from './activities.controller';
import { ActivitiesService } from './activities.service';
import { BudgetsController } from './budgets.controller';
import { BudgetsService } from './budgets.service';
import { DaysController } from './days.controller';
import { DaysService } from './days.service';
import { ItinerariesController } from './itineraries.controller';
import { ItinerariesService } from './itineraries.service';
import { ItineraryContextController } from './itinerary-context.controller';
import { ItineraryContextService } from './itinerary-context.service';
import { PublicItinerariesService } from './public-itineraries.service';
import { Activity, ActivitySchema } from './schemas/activity.schema';
import { BudgetEntry, BudgetEntrySchema } from './schemas/budget-entry.schema';
import { ItineraryDay, ItineraryDaySchema } from './schemas/itinerary-day.schema';
import { Itinerary, ItinerarySchema } from './schemas/itinerary.schema';
import { TransportCost, TransportCostSchema } from './schemas/transport-cost.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Itinerary.name, schema: ItinerarySchema },
      { name: ItineraryDay.name, schema: ItineraryDaySchema },
      { name: Activity.name, schema: ActivitySchema },
      { name: BudgetEntry.name, schema: BudgetEntrySchema },
      { name: TransportCost.name, schema: TransportCostSchema },
      { name: City.name, schema: CitySchema },
      { name: Airport.name, schema: AirportSchema },
    ]),
    ReferenceModule,
    UsersModule,
    UploadsModule,
    ExchangeRatesModule,
    FlightsModule,
    HotelBookingsModule,
  ],
  controllers: [
    ItinerariesController,
    DaysController,
    ActivitiesController,
    BudgetsController,
    ItineraryContextController,
  ],
  providers: [
    ItinerariesService,
    DaysService,
    ActivitiesService,
    BudgetsService,
    PublicItinerariesService,
    ItineraryContextService,
  ],
  exports: [ItinerariesService, MongooseModule],
})
export class ItinerariesModule {}