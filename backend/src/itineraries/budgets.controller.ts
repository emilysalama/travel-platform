import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiOperation,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { AuthUser } from '../auth/auth-user.interface';
import { CurrentUser } from '../auth/decorators';
import { BudgetsService } from './budgets.service';
import { CreateBudgetEntryDto } from './dto/create-budget-entry.dto';
import { CreateTransportCostDto } from './dto/create-transport-cost.dto';
import { UpdateBudgetEntryDto } from './dto/update-budget-entry.dto';
import { UpdateTransportCostDto } from './dto/update-transport-cost.dto';
import { ParseObjectIdPipe } from './pipes/parse-object-id.pipe';

@ApiTags('Itinerary budgets')
@Controller()
export class BudgetsController {
  constructor(private readonly service: BudgetsService) {}

  @Get('itineraries/:id/budgets')
  @ApiOperation({
    summary:
      'List budget entries and transport costs in their original currencies (ITN-14, ITN-16)',
  })
  list(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseObjectIdPipe) id: string,
  ) {
    return this.service.list(id, user.id);
  }

  @Get('itineraries/:id/budgets/summary')
  @ApiOperation({
    summary: 'Get the combined itinerary budget converted to a target currency (ITN-18)',
  })
  @ApiQuery({
    name: 'currency',
    required: true,
    example: 'EGP',
    description: 'Three-letter target currency code',
  })
  @ApiResponse({ status: 400, description: 'Missing or unsupported currency' })
  @ApiResponse({ status: 502, description: 'Exchange rate provider returned an error' })
  @ApiResponse({ status: 503, description: 'Exchange rate provider is unavailable' })
  async summary(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseObjectIdPipe) id: string,
    @Query('currency') currency?: string,
  ) {
    if (!currency?.trim()) {
      throw new BadRequestException(
        'The currency query parameter is required',
      );
    }

    return this.service.getSummary(id, user.id, currency);
  }

  @Post('itineraries/:id/days/:dayId/budgets')
  @ApiOperation({ summary: 'Add a budget entry to a day (ITN-14)' })
  @ApiResponse({
    status: 400,
    description: 'Invalid category, amount or currency code',
  })
  addEntry(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseObjectIdPipe) id: string,
    @Param('dayId', ParseObjectIdPipe) dayId: string,
    @Body() dto: CreateBudgetEntryDto,
  ) {
    return this.service.addEntry(id, dayId, user.id, dto);
  }

  @Patch('budgets/:id')
  @ApiOperation({ summary: 'Update a budget entry (ITN-14)' })
  updateEntry(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: UpdateBudgetEntryDto,
  ) {
    return this.service.updateEntry(id, user.id, dto);
  }

  @Delete('budgets/:id')
  @HttpCode(200)
  @ApiOperation({ summary: 'Delete a budget entry (ITN-14)' })
  removeEntry(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseObjectIdPipe) id: string,
  ) {
    return this.service.removeEntry(id, user.id);
  }

  @Post('itineraries/:id/transport-costs')
  @ApiOperation({ summary: 'Add an intercity transport cost (ITN-16)' })
  addTransport(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: CreateTransportCostDto,
  ) {
    return this.service.addTransport(id, user.id, dto);
  }

  @Patch('transport-costs/:id')
  @ApiOperation({ summary: 'Update a transport cost (ITN-16)' })
  updateTransport(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: UpdateTransportCostDto,
  ) {
    return this.service.updateTransport(id, user.id, dto);
  }

  @Delete('transport-costs/:id')
  @HttpCode(200)
  @ApiOperation({ summary: 'Delete a transport cost (ITN-16)' })
  removeTransport(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseObjectIdPipe) id: string,
  ) {
    return this.service.removeTransport(id, user.id);
  }
}