import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../auth/auth-user.interface';
import { CurrentUser } from '../auth/decorators';
import { Role } from '../common/enums';
import { CreateItineraryDto } from './dto/create-itinerary.dto';
import { UpdateItineraryDto } from './dto/update-itinerary.dto';
import { ItinerariesService } from './itineraries.service';
import { ParseObjectIdPipe } from './pipes/parse-object-id.pipe';

@ApiTags('Itineraries')
@Controller('itineraries')
export class ItinerariesController {
  constructor(private readonly service: ItinerariesService) {}

  @Post()
  @ApiOperation({ summary: 'Create an itinerary (ITN-01)' })
  @ApiResponse({ status: 201, description: 'Created' })
  @ApiResponse({ status: 400, description: 'Validation error' })
  @ApiResponse({ status: 401, description: 'Not logged in' })
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateItineraryDto) {
    return this.service.create(user.id, dto);
  }

  @Get()
  @ApiOperation({ summary: 'List my itineraries, paginated (ITN-03)' })
  @ApiQuery({ name: 'page', required: false, type: Number })
  findMine(@CurrentUser() user: AuthUser, @Query('page') page?: string) {
    return this.service.findMine(user.id, Math.max(1, Number(page) || 1));
  }

  // NOTE: later, GET 'public/search' and 'public/:id' must be declared ABOVE ':id'

  @Get(':id')
  @ApiOperation({ summary: 'Get one of my itineraries; admins may view hidden reported itineraries (ITN-03, GEN-10)' })
  @ApiResponse({ status: 404, description: 'Not found, or not visible to this account' })
  findOne(@CurrentUser() user: AuthUser, @Param('id', ParseObjectIdPipe) id: string) {
    return this.service.findOne(id, user.id, user.role === Role.ADMIN);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update my itinerary (ITN-01)' })
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: UpdateItineraryDto,
  ) {
    return this.service.update(id, user.id, dto);
  }

  @Delete(':id')
  @HttpCode(200)
  @ApiOperation({ summary: 'Delete my itinerary (ITN-01)' })
  remove(@CurrentUser() user: AuthUser, @Param('id', ParseObjectIdPipe) id: string) {
    return this.service.remove(id, user.id);
  }
}
