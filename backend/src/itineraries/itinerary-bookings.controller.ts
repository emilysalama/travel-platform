import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
} from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import type { AuthUser } from '../auth/auth-user.interface';
import { CurrentUser, Roles } from '../auth/decorators';
import { ACCESS_COOKIE } from '../common/constants';
import { Role } from '../common/enums';
import { LinkBookingDto } from './dto/link-booking.dto';
import { ItineraryBookingsService } from './itinerary-bookings.service';
import { ParseObjectIdPipe } from './pipes/parse-object-id.pipe';

@ApiTags('Itineraries')
@ApiCookieAuth(ACCESS_COOKIE)
@Roles(Role.USER)
@Controller('itineraries/:id/bookings')
export class ItineraryBookingsController {
  constructor(private readonly service: ItineraryBookingsService) {}

  @Get()
  @ApiOperation({ summary: 'List confirmed bookings linked to an itinerary (ITN-27)' })
  @ApiParam({ name: 'id', description: 'Itinerary ObjectId' })
  list(
    @Param('id', ParseObjectIdPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.list(id, user.id);
  }

  @Post()
  @ApiOperation({ summary: 'Link a confirmed flight or hotel booking to an itinerary day (ITN-27)' })
  @ApiParam({ name: 'id', description: 'Itinerary ObjectId' })
  link(
    @Param('id', ParseObjectIdPipe) id: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: LinkBookingDto,
  ) {
    return this.service.link(id, user.id, dto);
  }

  @Delete(':linkId')
  @ApiOperation({ summary: 'Unlink a booking from an itinerary (ITN-27)' })
  @ApiParam({ name: 'id', description: 'Itinerary ObjectId' })
  @ApiParam({ name: 'linkId', description: 'ItineraryBookingLink ObjectId' })
  unlink(
    @Param('id', ParseObjectIdPipe) id: string,
    @Param('linkId', ParseObjectIdPipe) linkId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.unlink(id, linkId, user.id);
  }
}
