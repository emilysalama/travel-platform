import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../auth/auth-user.interface';
import { CurrentUser, Public } from '../auth/decorators';
import { PaginationQueryDto } from '../common/dto/pagination-query.dto';
import { Role } from '../common/enums';
import { CreateItineraryDto } from './dto/create-itinerary.dto';
import { PublicSearchQueryDto } from './dto/public-search-query.dto';
import { UpdateItineraryDto } from './dto/update-itinerary.dto';
import { ItinerariesService } from './itineraries.service';
import { ParseObjectIdPipe } from './pipes/parse-object-id.pipe';
import { PublicItinerariesService } from './public-itineraries.service';

@ApiTags('Itineraries')
@Controller('itineraries')
export class ItinerariesController {
  constructor(
    private readonly service: ItinerariesService,
    private readonly publicService: PublicItinerariesService,
  ) {}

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
  findMine(@CurrentUser() user: AuthUser, @Query() query: PaginationQueryDto) {
    return this.service.findMine(user.id, query.page);
  }

  // Public routes: must stay ABOVE ':id'
  @Public()
  @Get('public/search')
  @ApiOperation({ summary: 'Search public itineraries by keyword (title, country, city), country, city and number of days (ITN-20, ITN-21)' })
  searchPublic(@Query() query: PublicSearchQueryDto) {
    return this.publicService.search(query);
  }

  @Public()
  @Get('public/:id')
  @ApiOperation({ summary: 'View a public itinerary with days (notes), activities (images, cost) and author (ITN-21)' })
  @ApiResponse({ status: 404, description: 'Not found, private, hidden, or its owner is deactivated' })
  findPublic(@Param('id', ParseObjectIdPipe) id: string) {
    return this.publicService.findPublic(id);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get one of my itineraries; admins may view hidden reported itineraries (ITN-03, GEN-10)' })
  @ApiResponse({ status: 404, description: 'Not found, or not visible to this account' })
  findOne(@CurrentUser() user: AuthUser, @Param('id', ParseObjectIdPipe) id: string) {
    return this.service.findOne(id, user.id, user.role === Role.ADMIN);
  }

  @Post(':id/clone')
  @ApiOperation({ summary: 'Clone a public itinerary into my own private copy, with attribution (ITN-21)' })
  @ApiResponse({ status: 201, description: 'Private copy created' })
  @ApiResponse({ status: 404, description: 'Not found, or not public' })
  clone(@CurrentUser() user: AuthUser, @Param('id', ParseObjectIdPipe) id: string) {
    return this.publicService.clone(id, user.id);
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
  @ApiOperation({ summary: 'Delete my itinerary and everything in it (ITN-01)' })
  remove(@CurrentUser() user: AuthUser, @Param('id', ParseObjectIdPipe) id: string) {
    return this.service.remove(id, user.id);
  }
}