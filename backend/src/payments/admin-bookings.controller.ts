import { Controller, Get, Query } from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Roles } from '../auth/decorators';
import { ACCESS_COOKIE } from '../common/constants';
import { Role } from '../common/enums';
import { AdminBookingsService } from './admin-bookings.service';
import { AdminBookingsQueryDto } from './dto/admin-bookings-query.dto';

@ApiTags('Administration')
@ApiCookieAuth(ACCESS_COOKIE)
@Roles(Role.ADMIN)
@Controller('admin/bookings')
export class AdminBookingsController {
  constructor(private readonly adminBookingsService: AdminBookingsService) {}

  @Get()
  @ApiOperation({
    summary:
      'ACC-17: List all flight and hotel bookings (admin read-only, paginated)',
  })
  @ApiResponse({ status: 200, description: 'Paginated booking list' })
  listAll(@Query() query: AdminBookingsQueryDto) {
    return this.adminBookingsService.listAllBookings(query);
  }
}
