
import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { UsersModule } from '../users/users.module';

import {
  Hotel,
  HotelSchema,
} from '../hotels/schemas/hotel.schema';

import {
  Airline,
  AirlineSchema,
} from '../airlines/schemas/airline.schema';

import {
  AdminAccountsController,
} from './admin-accounts.controller';

import {
  AdminAccountsService,
} from './admin-accounts.service';

import {
  AdminProvidersController,
} from './admin-providers.controller';

import {
  AdminProvidersService,
} from './admin-providers.service';

@Module({
  imports: [
    UsersModule,

    MongooseModule.forFeature([
      {
        name: Hotel.name,
        schema: HotelSchema,
      },
      {
        name: Airline.name,
        schema: AirlineSchema,
      },
    ]),
  ],

  controllers: [
    AdminAccountsController,
    AdminProvidersController,
  ],

  providers: [
    AdminAccountsService,
    AdminProvidersService,
  ],
})
export class AdminModule {}
