import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../auth/auth-user.interface';
import { CurrentUser } from '../auth/decorators';
import { DaysService } from './days.service';
import { CreateDayDto } from './dto/create-day.dto';
import { ReorderDaysDto } from './dto/reorder-days.dto';
import { UpdateDayDto } from './dto/update-day.dto';
import { ParseObjectIdPipe } from './pipes/parse-object-id.pipe';

@ApiTags('Itinerary days')
@Controller('itineraries')
export class DaysController {
  constructor(private readonly service: DaysService) {}

  @Get(':id/days')
  @ApiOperation({ summary: 'List days with derived dates, activities and city groups (ITN-05, ITN-08)' })
  list(@CurrentUser() user: AuthUser, @Param('id', ParseObjectIdPipe) id: string) {
    return this.service.list(id, user.id);
  }

  @Post(':id/days')
  @ApiOperation({ summary: 'Add a day, optionally at a position; renumbers the rest (ITN-05)' })
  @ApiResponse({ status: 400, description: 'Validation error or day limit reached' })
  add(@CurrentUser() user: AuthUser, @Param('id', ParseObjectIdPipe) id: string, @Body() dto: CreateDayDto) {
    return this.service.add(id, user.id, dto);
  }

  // MUST stay above ':dayId', or "reorder" would be read as a day id
  @Patch(':id/days/reorder')
  @ApiOperation({ summary: 'Reorder days; renumbers and recalculates dates (ITN-08)' })
  reorder(@CurrentUser() user: AuthUser, @Param('id', ParseObjectIdPipe) id: string, @Body() dto: ReorderDaysDto) {
    return this.service.reorder(id, user.id, dto);
  }

  @Patch(':id/days/:dayId')
  @ApiOperation({ summary: 'Change the city of a day (ITN-05)' })
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseObjectIdPipe) id: string,
    @Param('dayId', ParseObjectIdPipe) dayId: string,
    @Body() dto: UpdateDayDto,
  ) {
    return this.service.update(id, dayId, user.id, dto);
  }

  @Delete(':id/days/:dayId')
  @HttpCode(200)
  @ApiOperation({ summary: 'Delete a day and its activities; renumbers the rest (ITN-07)' })
  remove(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseObjectIdPipe) id: string,
    @Param('dayId', ParseObjectIdPipe) dayId: string,
  ) {
    return this.service.remove(id, dayId, user.id);
  }
}