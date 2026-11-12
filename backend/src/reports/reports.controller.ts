import {
  Body,
  ConflictException,
  Controller,
  Post,
  Req,
  UnauthorizedException,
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
} from '@nestjs/swagger';
import { Request } from 'express';
import { Types } from 'mongoose';
import { CreateReportDto } from './dto/create-report.dto';
import { ReportsService } from './reports.service';

interface AuthenticatedRequest extends Request {
  user?: { _id?: Types.ObjectId | string };
}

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
  @ApiUnauthorizedResponse({ description: 'Authentication is required' })
  async create(@Req() request: AuthenticatedRequest, @Body() body: CreateReportDto) {
    const userId = request.user?._id;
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
}
