import {
  Controller,
  Get,
  Param,
} from '@nestjs/common';

import {
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';

import { HotelsService } from './hotels.service';
import { Public } from '../auth/decorators';

@ApiTags('Hotels')
@Controller('hotels')
export class HotelsController {
  constructor(
    private readonly hotelsService: HotelsService,
  ) {}

  // =====================================
  // HTL-02: GET HOTEL DETAILS
  // =====================================

  @Public()
  @Get(':id')
  @ApiOperation({
    summary: 'HTL-02: Get hotel details',
  })
  @ApiParam({
    name: 'id',
    description: 'MongoDB hotel ID',
  })
  @ApiResponse({
    status: 200,
    description: 'Hotel details retrieved successfully',
  })
  @ApiResponse({
    status: 400,
    description: 'Invalid hotel ID',
  })
  @ApiResponse({
    status: 404,
    description: 'Hotel not found',
  })
  async getHotel(
    @Param('id') hotelId: string,
  ) {
    return this.hotelsService.getHotelDetails(
      hotelId,
    );
  }

  // =====================================
  // HTL-03: GET HOTEL ROOMS
  // =====================================

  @Public()
  @Get(':id/rooms')
  @ApiOperation({
    summary: 'HTL-03: Get rooms for a hotel',
    description:
      'Retrieves the rooms associated with a hotel.',
  })
  @ApiParam({
    name: 'id',
    description: 'MongoDB hotel ID',
  })
  @ApiResponse({
    status: 200,
    description: 'Hotel rooms retrieved successfully',
  })
  @ApiResponse({
    status: 400,
    description: 'Invalid hotel ID',
  })
  @ApiResponse({
    status: 404,
    description: 'Hotel not found',
  })
  async getHotelRooms(
    @Param('id') hotelId: string,
  ) {
    return this.hotelsService.getHotelRooms(
      hotelId,
    );
  }

  // =====================================
  // HTL-09 / HTL-10: GET HOTEL POLICIES
  // =====================================

  @Public()
  @Get(':id/policies')
  @ApiOperation({
    summary: 'HTL-09/10: Get hotel policies',
  })
  @ApiParam({
    name: 'id',
    description: 'MongoDB hotel ID',
  })
  @ApiResponse({
    status: 200,
    description: 'Hotel policies retrieved successfully',
  })
  @ApiResponse({
    status: 400,
    description: 'Invalid hotel ID',
  })
  @ApiResponse({
    status: 404,
    description: 'Hotel or hotel policy not found',
  })
  async getHotelPolicies(
    @Param('id') hotelId: string,
  ) {
    return this.hotelsService.getHotelPolicy(
      hotelId,
    );
  }
}
