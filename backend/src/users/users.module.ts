import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { FlightBooking, FlightBookingSchema } from '../flight-bookings/schemas/flight-booking.schema';
import { HotelBooking, HotelBookingSchema } from '../hotel-bookings/schemas/hotel-booking.schema';
import { ReferenceModule } from '../reference/reference.module';
import { User, UserSchema } from './schemas/user.schema';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: User.name, schema: UserSchema },
      // Read-only here: used to block deactivation while upcoming Confirmed bookings exist (ACC-12)
      { name: FlightBooking.name, schema: FlightBookingSchema },
      { name: HotelBooking.name, schema: HotelBookingSchema },
    ]),
    ReferenceModule, // exports the Country model used to validate preferredCurrency
  ],
  controllers: [UsersController],
  providers: [UsersService],
  // Other modules: import UsersModule, then @InjectModel(User.name) works for them too
  exports: [MongooseModule, UsersService],
})
export class UsersModule {}
