import { NotificationsModule } from '../notifications/notifications.module';
import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';



import { HotelCancellationService } from './hotel-cancellation.service';

import { HotelPolicy, HotelPolicySchema } from '../hotels/schemas/hotel-policy.schema';

import { HotelSearchService } from './search/hotel-search.service';

import { Review, ReviewSchema } from '../reviews/schemas/review.schema';

import {
  HotelBooking,
  HotelBookingSchema,
} from './schemas/hotel-booking.schema';

import { HotelBookingsService } from './hotel-bookings.service';

import {
  HotelRoomInventoryService,
} from '../hotels/hotel-room-inventory.service';

import {
  Hotel,
  HotelSchema,
} from '../hotels/schemas/hotel.schema';

import {
  Room,
  RoomSchema,
} from '../hotels/schemas/room.schema';

import {
  RoomAvailability,
  RoomAvailabilitySchema,
} from '../hotels/schemas/room-availability.schema';

import {
  ROOM_INVENTORY,
} from './rules/room-inventory.port';

import { HotelBookingsController } from './hotel-bookings.controller';
import { User, UserSchema } from '../users/schemas/user.schema';

@Module({
  imports: [
    NotificationsModule,
    MongooseModule.forFeature([
      {
        name: HotelBooking.name,
        schema: HotelBookingSchema,
      },
      { name: Review.name, schema: ReviewSchema },
      {
        name: Hotel.name,
        schema: HotelSchema,
      },
      {
        name: Room.name,
        schema: RoomSchema,
      },
      {
        name: RoomAvailability.name,
        schema: RoomAvailabilitySchema,
      },
      { name: HotelPolicy.name, 
        schema: HotelPolicySchema 
      },
      { name: User.name, schema: UserSchema },
    ]),
  ],

  controllers: [HotelBookingsController],
  providers: [
    HotelRoomInventoryService,HotelSearchService,

    {
      provide: ROOM_INVENTORY,
      useExisting: HotelRoomInventoryService,
    },

    HotelBookingsService,
    HotelCancellationService,
  ],

  exports: [
    MongooseModule,
    HotelBookingsService,
    HotelSearchService
  ],
})
export class HotelBookingsModule {}
