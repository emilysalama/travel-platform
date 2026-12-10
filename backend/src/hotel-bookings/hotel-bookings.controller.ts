import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { AuthUser } from '../auth/auth-user.interface';
import { CurrentUser, Roles } from '../auth/decorators';
import { ACCESS_COOKIE } from '../common/constants';
import { Role } from '../common/enums';
import { CreateHotelBookingDto } from './dto/create-hotel-booking.dto';
import { ListHotelBookingsQueryDto } from './dto/list-hotel-bookings-query.dto';
import { HotelBookingsService } from './hotel-bookings.service';
import { HotelCancellationService } from './hotel-cancellation.service';

@ApiTags('Hotel Bookings')
@ApiCookieAuth(ACCESS_COOKIE)
@Controller('hotel-bookings')
export class HotelBookingsController {
  constructor(
    private readonly service: HotelBookingsService,
    private readonly cancellation: HotelCancellationService,
  ) {}

  @Post()
  @Roles(Role.USER)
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

  @Get(':id/refund-preview')
  @ApiOperation({
    summary: 'See the refund before cancelling',
    description:
      "Refund the user would get if they cancelled now, from the hotel's cancellation tiers on the full total (HTL-21).",
  })
  @ApiResponse({ status: 400, description: 'Not Confirmed, or check-in already reached' })
  @ApiResponse({ status: 403, description: 'Not your reservation' })
  refundPreview(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.cancellation.preview(id, user);
  }

  @Post(':id/cancel')
  @ApiOperation({
    summary: 'Cancel a whole reservation',
    description:
      'Cancels your own Confirmed reservation before check-in. All its rooms are released and a refund is issued from the hotel tiers (HTL-21, PAY-03).',
  })
  @ApiResponse({ status: 201, description: 'Cancelled, with the refund details' })
  @ApiResponse({ status: 400, description: 'Not Confirmed, or check-in already reached' })
  @ApiResponse({ status: 403, description: 'Not your reservation' })
  @ApiResponse({ status: 409, description: 'Cancelled by another request in the meantime' })
  cancel(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.cancellation.cancel(id, user);
  }
}