import {
  Body,
  BadRequestException,
  ConflictException,
  Controller,
  Post,
  Get,
  Param,
  Patch,
  Query,
  Req,
  UnauthorizedException,
  ForbiddenException,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiCookieAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiNotFoundResponse,
  ApiParam,
} from '@nestjs/swagger';
import { Types } from 'mongoose';
import { Role } from '../common/enums';
import { Roles } from '../auth/decorators';
import type { AuthenticatedRequest } from '../auth/auth-user.interface';
import { PaginationQueryDto } from '../common/dto/pagination-query.dto';
import { CreateReportDto } from './dto/create-report.dto';
import { ResolveReportDto } from './dto/resolve-report.dto';
import { ReportsService } from './reports.service';

@ApiTags('reports')
@ApiCookieAuth()
@Controller('reports')
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Post()
  @ApiOperation({ summary: 'Report a post, comment, review, or itinerary (GEN-09)' })
  @ApiBody({ type: CreateReportDto })
  @ApiCreatedResponse({ description: 'Report received and open for admin review' })
  @ApiBadRequestResponse({ description: 'Invalid target type, target ID, or reason' })
  @ApiConflictResponse({ description: 'You have already reported this item' })
  @ApiNotFoundResponse({ description: 'Report target not found or is not publicly available' })
  @ApiUnauthorizedResponse({ description: 'Authentication is required' })
  async create(@Req() request: AuthenticatedRequest, @Body() body: CreateReportDto) {
    const userId = request.user?.id;
    if (!userId || !Types.ObjectId.isValid(userId)) {
      throw new UnauthorizedException('Authentication is required');
    }
    try {
      return await this.reportsService.create(new Types.ObjectId(userId), body);
    } catch (error) {
      if (error instanceof ConflictException) throw error;
      if ((error as { code?: number })?.code === 11000) {
        throw new ConflictException('You have already reported this item');
      }
      throw error;
    }
  }

  @Get('admin/open')
  @Roles(Role.ADMIN)
  @ApiCookieAuth()
  @ApiOperation({ summary: 'List open content reports for admins (GEN-10)' })
  @ApiOkResponse({ description: 'Newest open reports with reporter details and pagination' })
  @ApiUnauthorizedResponse({ description: 'Authentication is required' })
  @ApiForbiddenResponse({ description: 'Admin role is required' })
  async listOpen(@Req() request: AuthenticatedRequest, @Query() query: PaginationQueryDto) {
    this.assertAdmin(request);
    return this.reportsService.listOpen(query);
  }

  @Patch('admin/:id/resolve')
  @Roles(Role.ADMIN)
  @ApiCookieAuth()
  @ApiOperation({ summary: 'Dismiss a report or hide/delete its content (GEN-10)' })
  @ApiParam({ name: 'id', description: 'Report ObjectId' })
  @ApiBody({ type: ResolveReportDto })
  @ApiOkResponse({ description: 'Report resolved and resolution audited' })
  @ApiBadRequestResponse({ description: 'Invalid action or target module is not yet integrated' })
  @ApiNotFoundResponse({ description: 'Open report not found or content no longer exists' })
  @ApiUnauthorizedResponse({ description: 'Authentication is required' })
  @ApiForbiddenResponse({ description: 'Admin role is required' })
  async resolve(@Req() request: AuthenticatedRequest, @Param('id') id: string, @Body() body: ResolveReportDto) {
    return this.reportsService.resolve(this.getAdminId(request), id, body);
  }

  @Patch('admin/content/:targetType/:targetId')
  @Roles(Role.ADMIN)
  @ApiCookieAuth()
  @ApiOperation({ summary: 'Hide or delete a post, comment, or review directly (GEN-10)' })
  @ApiParam({ name: 'targetType', enum: ['post', 'comment', 'review', 'itinerary'] })
  @ApiParam({ name: 'targetId', description: 'Content ObjectId' })
  @ApiBody({ type: ResolveReportDto, description: 'Use action hide or delete; itinerary support awaits M7 integration' })
  @ApiOkResponse({ description: 'Content moderated and action audited' })
  @ApiBadRequestResponse({ description: 'Invalid action or target module is not yet integrated' })
  @ApiUnauthorizedResponse({ description: 'Authentication is required' })
  @ApiForbiddenResponse({ description: 'Admin role is required' })
  async moderateContent(
    @Req() request: AuthenticatedRequest,
    @Param('targetType') targetType: string,
    @Param('targetId') targetId: string,
    @Body() body: ResolveReportDto,
  ) {
    this.assertAdmin(request);
    if (body.action === 'dismiss') throw new BadRequestException('Direct moderation action must be hide or delete');
    return this.reportsService.moderateContent(this.getAdminId(request), targetType, targetId, body.action);
  }

  private getAdminId(request: AuthenticatedRequest): Types.ObjectId {
    this.assertAdmin(request);
    return new Types.ObjectId(request.user!.id);
  }

  private assertAdmin(request: AuthenticatedRequest): void {
    const id = request.user?.id;
    if (!id || !Types.ObjectId.isValid(id)) throw new UnauthorizedException('Authentication is required');
    if (request.user?.role !== Role.ADMIN) throw new ForbiddenException('Admin role is required');
  }
}
