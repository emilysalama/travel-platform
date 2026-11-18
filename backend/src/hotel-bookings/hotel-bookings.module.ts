
import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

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

@Module({
  imports: [
    MongooseModule.forFeature([
      {
        name: HotelBooking.name,
        schema: HotelBookingSchema,
      },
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
    ]),
  ],

  controllers: [HotelBookingsController],
  providers: [
    HotelRoomInventoryService,

    {
      provide: ROOM_INVENTORY,
      useExisting: HotelRoomInventoryService,
    },

    HotelBookingsService,
  ],

  exports: [
    MongooseModule,
    HotelBookingsService,
  ],
})
export class HotelBookingsModule {}
