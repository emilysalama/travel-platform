import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AirlinesModule } from '../airlines/airlines.module';
import { FlightsController } from './flights.controller';
import { FlightsService } from './flights.service';
import { FlightsStatusScheduler } from './flights-status.scheduler';
import { Airport, AirportSchema } from '../reference/schemas/airport.schema';
import { Flight, FlightSchema } from './schemas/flight.schema';

@Module({
  imports: [
    AirlinesModule,
    MongooseModule.forFeature([
      { name: Airport.name, schema: AirportSchema },
      { name: Flight.name, schema: FlightSchema },
    ]),
  ],
  controllers: [FlightsController],
  providers: [FlightsService, FlightsStatusScheduler],
  exports: [FlightsService, MongooseModule],
})
export class FlightsModule {}
