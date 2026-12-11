
import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { UploadsModule } from '../uploads/uploads.module';
import { ReferenceModule } from '../reference/reference.module';

import { HotelsService } from './hotels.service';
import { HotelSearchController } from '../hotel-bookings/search/hotel-search.controller';
import { HotelsController } from './hotels.controller';

import {
  HotelRoomInventoryService,
} from './hotel-room-inventory.service';

import {
  Hotel,
  HotelSchema,
} from './schemas/hotel.schema';

import {
  Room,
  RoomSchema,
} from './schemas/room.schema';

import {
  RoomAvailability,
  RoomAvailabilitySchema,
} from './schemas/room-availability.schema';

import {
  HotelPolicy,
  HotelPolicySchema,
} from './schemas/hotel-policy.schema';

import {
  ROOM_INVENTORY,
} from '../hotel-bookings/rules/room-inventory.port';

import {
  HotelBookingsModule,
} from '../hotel-bookings/hotel-bookings.module';

import {
  HotelBookingsService,
} from '../hotel-bookings/hotel-bookings.service';

import {
  HOTEL_RESERVATION_READER,
} from './hotels.service';

@Module({
  imports: [
    MongooseModule.forFeature([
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
      {
        name: HotelPolicy.name,
        schema: HotelPolicySchema,
      },
    ]),

    HotelBookingsModule,
    UploadsModule,
    ReferenceModule,
  ],

  controllers: [
    HotelSearchController,
    HotelsController,
  ],

  providers: [
    HotelsService,

    HotelRoomInventoryService,

    {
      provide: ROOM_INVENTORY,
      useExisting: HotelRoomInventoryService,
    },

    {
      provide: HOTEL_RESERVATION_READER,
      useExisting: HotelBookingsService,
    },
  ],

  exports: [
    HotelsService,
    ROOM_INVENTORY,
  ],
})
export class HotelsModule {}
