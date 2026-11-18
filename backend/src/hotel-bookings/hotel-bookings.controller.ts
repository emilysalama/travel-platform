import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { AuthUser } from '../auth/auth-user.interface';
import { CurrentUser } from '../auth/decorators';
import { ACCESS_COOKIE } from '../common/constants';
import { CreateHotelBookingDto } from './dto/create-hotel-booking.dto';
import { ListHotelBookingsQueryDto } from './dto/list-hotel-bookings-query.dto';
import { HotelBookingsService } from './hotel-bookings.service';

@ApiTags('Hotel Bookings')
@ApiCookieAuth(ACCESS_COOKIE)
@Controller('hotel-bookings')
export class HotelBookingsController {
  constructor(private readonly service: HotelBookingsService) {}

  @Post()
  @ApiOperation({
    summary: 'Reserve one or more rooms (held for 10 minutes)',
    description:
      'Books the selected rooms of one hotel as a single Pending Payment reservation. If any room is unavailable nothing is held (HTL-16, HTL-18).',
  })
  @ApiResponse({ status: 201, description: 'Pending Payment reservation with hold expiry' })
  @ApiResponse({ status: 400, description: 'Invalid dates, guests or rooms' })
  @ApiResponse({ status: 404, description: 'Hotel not found or not bookable' })
  @ApiResponse({ status: 409, description: 'A room is no longer available' })
  create(@Body() dto: CreateHotelBookingDto, @CurrentUser() user: AuthUser) {
    return this.service.createReservation(dto, user.id);
  }

  @Get()
  @ApiOperation({
    summary: 'List my hotel reservations',
    description: 'Grouped as upcoming, past or cancelled; 10 per page (HTL-20).',
  })
  list(@Query() query: ListHotelBookingsQueryDto, @CurrentUser() user: AuthUser) {
    return this.service.listMine(user.id, query);
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Get one hotel reservation',
    description: 'Only the owner (or an admin) can open it (HTL-20, ACC-11).',
  })
  @ApiResponse({ status: 403, description: 'Not your reservation' })
  @ApiResponse({ status: 404, description: 'Reservation not found' })
  getOne(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.service.getOne(id, user);
  }
}
