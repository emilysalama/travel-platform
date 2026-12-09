import { Controller, Get, Query } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Roles } from '../auth/decorators';
import { ACCESS_COOKIE } from '../common/constants';
import { Role } from '../common/enums';
import { AdminAnalyticsService } from './admin-analytics.service';

@ApiTags('Admin')
@ApiCookieAuth(ACCESS_COOKIE)
@Roles(Role.ADMIN)
@Controller('admin/analytics')
export class AdminAnalyticsController {
  constructor(private readonly analytics: AdminAnalyticsService) {}

  @Get()
  @ApiOperation({
    summary: 'Bookings and revenue analytics per provider over a date range (BON-01)',
  })
  @ApiQuery({ name: 'from', required: false, example: '2026-12-01' })
  @ApiQuery({ name: 'to', required: false, example: '2026-12-31' })
  getAnalytics(@Query('from') from?: string, @Query('to') to?: string) {
    return this.analytics.getAnalytics(from, to);
  }
}
