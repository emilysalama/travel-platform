import {
  Controller,
  Get,
  Param,
  Query,
} from '@nestjs/common';
import {
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';

import { HotelsService } from './hotels.service';

@ApiTags('Hotels')
@Controller('hotels')
export class HotelsController {
  constructor(
    private readonly hotelsService: HotelsService,
  ) {}

  @Get(':id')
  @ApiOperation({
    summary: 'HTL-02: Get hotel details',
  })
  @ApiParam({
    name: 'id',
    description: 'MongoDB hotel ID',
  })
  async getHotel(@Param('id') hotelId: string) {
    return this.hotelsService.getHotelDetails(hotelId);
  }
}