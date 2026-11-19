import { forwardRef, Module } from '@nestjs/common';
import { PaymentsModule } from '../payments/payments.module';
import { NotificationsModule } from '../notifications/notifications.module';
import {
  FlightBooking,
  FlightBookingSchema,
} from '../flight-bookings/schemas/flight-booking.schema';
import { FlightCancellationService } from './flight-cancellation.service';
import { MongooseModule } from '@nestjs/mongoose';
import { AirlinesModule } from '../airlines/airlines.module';
import { FlightsController } from './flights.controller';
import { FlightsService } from './flights.service';
import { FlightsStatusScheduler } from './flights-status.scheduler';
import { Airport, AirportSchema } from '../reference/schemas/airport.schema';
import { Flight, FlightSchema } from './schemas/flight.schema';
import { FlightAirlineBookingsService } from './flight-airline-bookings.service';
import { FlightScheduleService } from './flight-schedule.service';

@Module({
  imports: [
    AirlinesModule,
    forwardRef(() => PaymentsModule),
    NotificationsModule,
    MongooseModule.forFeature([
      { name: Airport.name, schema: AirportSchema },
      { name: Flight.name, schema: FlightSchema },
      { name: FlightBooking.name, schema: FlightBookingSchema },
    ]),
  ],
  controllers: [FlightsController],
  providers: [
    FlightsService,
    FlightsStatusScheduler,
    FlightAirlineBookingsService,
    FlightScheduleService,
    FlightCancellationService,
  ],
  exports: [FlightsService, MongooseModule],
})
export class FlightsModule {}
