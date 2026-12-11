import { Controller, Get, Param, Patch, Query } from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Types } from 'mongoose';
import type { AuthUser } from '../auth/auth-user.interface';
import { CurrentUser } from '../auth/decorators';
import { PaginationQueryDto } from '../common/dto/pagination-query.dto';
import { NotificationsService } from './notifications.service';

@ApiTags('notifications')
@ApiCookieAuth()
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get()
  @ApiOperation({ summary: 'List my in-app notifications (GEN-01)' })
  @ApiQuery({ name: 'page', required: false, type: Number, description: 'Page number; page size is 10' })
  @ApiOkResponse({ description: 'Notifications ordered newest first with pagination metadata' })
  @ApiUnauthorizedResponse({ description: 'Authentication is required' })
  async listMine(@CurrentUser() user: AuthUser, @Query() query: PaginationQueryDto) {
    return this.notificationsService.listForUser(this.getRecipientId(user), query);
  }

  @Get('unread-count')
  @ApiOperation({ summary: 'Get my unread notification count (GEN-01)' })
  @ApiOkResponse({ description: 'Unread notification count' })
  @ApiUnauthorizedResponse({ description: 'Authentication is required' })
  async unreadCount(@CurrentUser() user: AuthUser) {
    return this.notificationsService.getUnreadCount(this.getRecipientId(user));
  }

  @Patch('read-all')
  @ApiOperation({ summary: 'Mark all my unread notifications as read (GEN-01)' })
  @ApiOkResponse({ description: 'Number of notifications marked as read' })
  @ApiUnauthorizedResponse({ description: 'Authentication is required' })
  async markAllAsRead(@CurrentUser() user: AuthUser) {
    return this.notificationsService.markAllAsRead(this.getRecipientId(user));
  }

  @Patch(':id/read')
  @ApiOperation({ summary: 'Mark one of my notifications as read (GEN-01)' })
  @ApiParam({ name: 'id', description: 'Notification ObjectId' })
  @ApiOkResponse({ description: 'Updated notification' })
  @ApiNotFoundResponse({ description: 'Notification not found' })
  @ApiUnauthorizedResponse({ description: 'Authentication is required' })
  async markAsRead(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.notificationsService.markAsRead(this.getRecipientId(user), id);
  }

  private getRecipientId(user: AuthUser): Types.ObjectId {
    return new Types.ObjectId(user.id);
  }
}
