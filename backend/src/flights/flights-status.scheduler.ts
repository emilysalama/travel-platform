import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Cron, CronExpression } from '@nestjs/schedule';
import { Model } from 'mongoose';
import { BookingStatus } from '../common/enums';
import { finishedFlightBookingsFilter } from '../flight-bookings/flight-booking-lifecycle';
import { FlightBooking } from '../flight-bookings/schemas/flight-booking.schema';
import { FlightsService } from './flights.service';

@Injectable()
export class FlightsStatusScheduler {
  constructor(
    private readonly flightsService: FlightsService,
    @InjectModel(FlightBooking.name)
    private readonly bookingModel: Model<FlightBooking>,
  ) {}

  @Cron(CronExpression.EVERY_MINUTE)
  async markDepartedFlights(): Promise<number> {
    const departed = await this.flightsService.markFlightsDeparted();
    await this.completeFinishedBookings(new Date());
    return departed;
  }

  /** GEN-11: Confirmed bookings whose flights have all arrived become Completed. */
  async completeFinishedBookings(now: Date): Promise<number> {
    const result = await this.bookingModel
      .updateMany(finishedFlightBookingsFilter(now), { $set: { status: BookingStatus.COMPLETED } })
      .exec();
    return result.modifiedCount;
  }
}
