import { Controller, Get, Param, Patch, Query, Req, UnauthorizedException } from '@nestjs/common';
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
import { Request } from 'express';
import { Types } from 'mongoose';
import { PaginationQueryDto } from '../common/dto/pagination-query.dto';
import { NotificationsService } from './notifications.service';

interface AuthenticatedRequest extends Request {
  user?: { _id?: Types.ObjectId | string };
}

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
  async listMine(@Req() request: AuthenticatedRequest, @Query() query: PaginationQueryDto) {
    return this.notificationsService.listForUser(this.getRecipientId(request), query);
  }

  @Get('unread-count')
  @ApiOperation({ summary: 'Get my unread notification count (GEN-01)' })
  @ApiOkResponse({ description: 'Unread notification count' })
  @ApiUnauthorizedResponse({ description: 'Authentication is required' })
  async unreadCount(@Req() request: AuthenticatedRequest) {
    return this.notificationsService.getUnreadCount(this.getRecipientId(request));
  }

  @Patch(':id/read')
  @ApiOperation({ summary: 'Mark one of my notifications as read (GEN-01)' })
  @ApiParam({ name: 'id', description: 'Notification ObjectId' })
  @ApiOkResponse({ description: 'Updated notification' })
  @ApiNotFoundResponse({ description: 'Notification not found' })
  @ApiUnauthorizedResponse({ description: 'Authentication is required' })
  async markAsRead(@Req() request: AuthenticatedRequest, @Param('id') id: string) {
    return this.notificationsService.markAsRead(this.getRecipientId(request), id);
  }

  private getRecipientId(request: AuthenticatedRequest): Types.ObjectId {
    const userId = request.user?._id;
    if (!userId || !Types.ObjectId.isValid(userId)) {
      throw new UnauthorizedException('Authentication is required');
    }
    return new Types.ObjectId(userId);
  }
}
