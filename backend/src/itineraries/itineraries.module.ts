import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ActivitiesController } from './activities.controller';
import { ActivitiesService } from './activities.service';
import { DaysController } from './days.controller';
import { DaysService } from './days.service';
import { ItinerariesController } from './itineraries.controller';
import { ItinerariesService } from './itineraries.service';
import { Activity, ActivitySchema } from './schemas/activity.schema';
import { ItineraryDay, ItineraryDaySchema } from './schemas/itinerary-day.schema';
import { Itinerary, ItinerarySchema } from './schemas/itinerary.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Itinerary.name, schema: ItinerarySchema },
      { name: ItineraryDay.name, schema: ItineraryDaySchema },
      { name: Activity.name, schema: ActivitySchema },
    ]),
  ],
  controllers: [ItinerariesController, DaysController, ActivitiesController],
  providers: [ItinerariesService, DaysService, ActivitiesService],
  exports: [ItinerariesService, MongooseModule],
})
export class ItinerariesModule {}