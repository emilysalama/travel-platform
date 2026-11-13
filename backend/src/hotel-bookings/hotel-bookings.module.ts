import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import {
  HotelBooking,
  HotelBookingSchema,
} from './schemas/hotel-booking.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: HotelBooking.name, schema: HotelBookingSchema },
    ]),
  ],
  // Exported so other modules can query reservations (ACC-12, ACC-17, HTL-22, ITN)
  exports: [MongooseModule],
})
export class HotelBookingsModule {}
