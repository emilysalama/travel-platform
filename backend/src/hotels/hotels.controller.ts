import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';

import {
  ApiBody,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';

import { HotelsService } from './hotels.service';

import {
  CurrentUser,
  Public,
  Roles,
} from '../auth/decorators';

import { assertModeratorOf } from '../auth/ownership';
import type { AuthUser } from '../auth/auth-user.interface';

import { BookingStatus, ProviderType, Role } from '../common/enums';

import { CreateHotelDto } from './dto/create-hotel.dto';
import { UpdateHotelDto } from './dto/update-hotel.dto';

import { CreateRoomDto } from './dto/create-room.dto';
import { UpdateRoomDto } from './dto/update-room.dto';

import { CreateRoomAvailabilityDto } from './dto/create-room-availability.dto';
import { UpdateRoomAvailabilityDto } from './dto/update-room-availability.dto';

import { UpdateHotelPolicyDto } from './dto/update-hotel-policy.dto';

@ApiTags('Hotels')
@Controller('hotels')
export class HotelsController {
  constructor(
    private readonly hotelsService: HotelsService,
  ) {}

  // =====================================
  // HTL-01: CREATE HOTEL
  // ADMIN ONLY
  // =====================================

  @Roles(Role.ADMIN)
  @Post()
  @ApiOperation({
    summary: 'HTL-01: Create a new hotel',
  })
  @ApiBody({ type: CreateHotelDto })
  @ApiResponse({
    status: 201,
    description: 'Hotel created successfully',
  })
  @ApiResponse({
    status: 400,
    description: 'Invalid hotel information',
  })
  @ApiResponse({
    status: 401,
    description: 'Authentication required',
  })
  @ApiResponse({
    status: 403,
    description: 'Administrator access required',
  })
  async createHotel(
    @Body() dto: CreateHotelDto,
  ) {
    return this.hotelsService.createHotel(dto);
  }

  // =====================================
  // HTL-02: GET HOTEL DETAILS
  // PUBLIC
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
    return this.hotelsService.getHotelDetails(hotelId);
  }

  // =====================================
  // HTL-01: UPDATE HOTEL PROFILE
  // ASSIGNED HOTEL MODERATOR
  // =====================================

  @Roles(Role.HOTEL_MODERATOR)
  @Patch(':id')
  @ApiOperation({
    summary: 'HTL-01: Update hotel profile',
    description:
      'For uploaded photos, first call POST /api/uploads/images with context=hotel, then include the returned URLs in the full photos array.',
  })
  @ApiParam({
    name: 'id',
    description: 'MongoDB hotel ID',
  })
  @ApiBody({ type: UpdateHotelDto })
  @ApiResponse({
    status: 200,
    description: 'Hotel updated successfully',
  })
  @ApiResponse({
    status: 403,
    description: 'Not assigned to this hotel',
  })
  @ApiResponse({
    status: 404,
    description: 'Hotel not found',
  })
  async updateHotel(
    @Param('id') hotelId: string,
    @Body() dto: UpdateHotelDto,
    @CurrentUser() user: AuthUser,
  ) {
    assertModeratorOf(
      user,
      ProviderType.HOTEL,
      hotelId,
    );

    return this.hotelsService.updateHotel(
      hotelId,
      dto,
    );
  }

  // =====================================
  // HTL-03: GET HOTEL ROOMS
  // PUBLIC
  // =====================================

  @Public()
  @Get(':id/rooms')
  @ApiOperation({
    summary: 'HTL-03: Get rooms for a hotel',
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
  // HTL-03: CREATE ROOM
  // ASSIGNED HOTEL MODERATOR
  // =====================================

  @Roles(Role.HOTEL_MODERATOR)
  @Post(':id/rooms')
  @ApiOperation({
    summary: 'HTL-03: Create a hotel room',
  })
  @ApiParam({
    name: 'id',
    description: 'MongoDB hotel ID',
  })
  @ApiBody({ type: CreateRoomDto })
  @ApiResponse({
    status: 201,
    description: 'Room created successfully',
  })
  @ApiResponse({
    status: 403,
    description: 'Not assigned to this hotel',
  })
  @ApiResponse({
    status: 409,
    description: 'Room name already exists',
  })
  async createRoom(
    @Param('id') hotelId: string,
    @Body() dto: CreateRoomDto,
    @CurrentUser() user: AuthUser,
  ) {
    assertModeratorOf(
      user,
      ProviderType.HOTEL,
      hotelId,
    );

    return this.hotelsService.createRoom(
      hotelId,
      dto,
    );
  }

  // =====================================
  // HTL-05: UPDATE ROOM
  // ASSIGNED HOTEL MODERATOR
  // =====================================

  @Roles(Role.HOTEL_MODERATOR)
  @Patch(':id/rooms/:roomId')
  @ApiOperation({
    summary: 'HTL-05: Update a hotel room',
  })
  @ApiParam({
    name: 'id',
    description: 'MongoDB hotel ID',
  })
  @ApiParam({
    name: 'roomId',
    description: 'MongoDB room ID',
  })
  @ApiBody({ type: UpdateRoomDto })
  @ApiResponse({
    status: 200,
    description: 'Room updated successfully',
  })
  @ApiResponse({
    status: 403,
    description: 'Not assigned to this hotel',
  })
  @ApiResponse({
    status: 404,
    description: 'Room not found',
  })
  @ApiResponse({
    status: 409,
    description: 'Room update conflicts with existing data',
  })
  async updateRoom(
    @Param('id') hotelId: string,
    @Param('roomId') roomId: string,
    @Body() dto: UpdateRoomDto,
    @CurrentUser() user: AuthUser,
  ) {
    assertModeratorOf(
      user,
      ProviderType.HOTEL,
      hotelId,
    );

    return this.hotelsService.updateRoom(
      hotelId,
      roomId,
      dto,
    );
  }

  // =====================================
  // HTL-06: DEACTIVATE ROOM
  // ASSIGNED HOTEL MODERATOR
  // =====================================

  @Roles(Role.HOTEL_MODERATOR)
  @Patch(':id/rooms/:roomId/deactivate')
  @ApiOperation({
    summary: 'HTL-06: Deactivate a room',
  })
  @ApiParam({
    name: 'id',
    description: 'MongoDB hotel ID',
  })
  @ApiParam({
    name: 'roomId',
    description: 'MongoDB room ID',
  })
  @ApiResponse({
    status: 200,
    description: 'Room deactivated successfully',
  })
  @ApiResponse({
    status: 409,
    description: 'Room cannot be deactivated due to reservations',
  })
  async deactivateRoom(
    @Param('id') hotelId: string,
    @Param('roomId') roomId: string,
    @CurrentUser() user: AuthUser,
  ) {
    assertModeratorOf(
      user,
      ProviderType.HOTEL,
      hotelId,
    );

    return this.hotelsService.deactivateRoom(
      hotelId,
      roomId,
    );
  }

  // =====================================
  // HTL-06: REACTIVATE ROOM
  // ASSIGNED HOTEL MODERATOR
  // =====================================

  @Roles(Role.HOTEL_MODERATOR)
  @Patch(':id/rooms/:roomId/reactivate')
  @ApiOperation({
    summary: 'HTL-06: Reactivate a room',
  })
  @ApiParam({
    name: 'id',
    description: 'MongoDB hotel ID',
  })
  @ApiParam({
    name: 'roomId',
    description: 'MongoDB room ID',
  })
  @ApiResponse({
    status: 200,
    description: 'Room reactivated successfully',
  })
  async reactivateRoom(
    @Param('id') hotelId: string,
    @Param('roomId') roomId: string,
    @CurrentUser() user: AuthUser,
  ) {
    assertModeratorOf(
      user,
      ProviderType.HOTEL,
      hotelId,
    );

    return this.hotelsService.reactivateRoom(
      hotelId,
      roomId,
    );
  }

  // =====================================
  // HTL-06: DELETE ROOM
  // ASSIGNED HOTEL MODERATOR
  // =====================================

  @Roles(Role.HOTEL_MODERATOR)
  @Delete(':id/rooms/:roomId')
  @ApiOperation({
    summary: 'HTL-06: Delete a room',
  })
  @ApiParam({
    name: 'id',
    description: 'MongoDB hotel ID',
  })
  @ApiParam({
    name: 'roomId',
    description: 'MongoDB room ID',
  })
  @ApiResponse({
    status: 200,
    description: 'Room deleted successfully',
  })
  @ApiResponse({
    status: 409,
    description: 'Room cannot be deleted because it has reservations',
  })
  async deleteRoom(
    @Param('id') hotelId: string,
    @Param('roomId') roomId: string,
    @CurrentUser() user: AuthUser,
  ) {
    assertModeratorOf(
      user,
      ProviderType.HOTEL,
      hotelId,
    );

    return this.hotelsService.deleteRoom(
      hotelId,
      roomId,
    );
  }

  // =====================================
  // HTL-04 / HTL-08: GET AVAILABILITY
  // ASSIGNED HOTEL MODERATOR
  // =====================================

  @Roles(Role.HOTEL_MODERATOR, Role.ADMIN)
  @Get(':id/room-status')
  @ApiOperation({
    summary: 'HTL-08: Room status per day range (Available, Booked with reference, Blocked)',
    description:
      'For each room of the hotel (inactive rooms included, isActive false), the requested range is split into periods with status Available, Booked (reference + reservationStatus; a Pending Payment hold has no reference yet), Blocked or Not available (no bookable range). end is exclusive; at most 366 days. The hotel’s moderator or an admin.',
  })
  @ApiParam({ name: 'id', description: 'MongoDB hotel ID' })
  @ApiQuery({ name: 'start', description: 'Start date (YYYY-MM-DD)', example: '2026-12-16' })
  @ApiQuery({ name: 'end', description: 'End date, exclusive (YYYY-MM-DD)', example: '2026-12-20' })
  @ApiResponse({ status: 200, description: '{ start, end, rooms: [{ roomId, roomName, type, isActive, periods: [{ from, to, status, reference?, reservationStatus? }] }] }' })
  @ApiResponse({ status: 400, description: 'Invalid date range' })
  @ApiResponse({ status: 403, description: 'Not this hotel’s moderator' })
  @ApiResponse({ status: 404, description: 'Hotel not found' })
  async getRoomStatus(
    @Param('id') hotelId: string,
    @Query('start') start: string,
    @Query('end') end: string,
    @CurrentUser() user: AuthUser,
  ) {
    assertModeratorOf(user, ProviderType.HOTEL, hotelId, { allowAdmin: true });
    return this.hotelsService.getRoomStatus(hotelId, start, end);
  }

  @Roles(Role.HOTEL_MODERATOR)
  @Get(':id/availability')
  @ApiOperation({
    summary: 'HTL-04/08: Get hotel availability',
    description:
      'Retrieves room availability and reservation references for a requested date range. Assigned hotel moderator only.',
  })
  @ApiParam({
    name: 'id',
    description: 'MongoDB hotel ID',
  })
  @ApiQuery({
    name: 'start',
    description: 'Start date (YYYY-MM-DD)',
    example: '2026-12-01',
  })
  @ApiQuery({
    name: 'end',
    description: 'End date (YYYY-MM-DD)',
    example: '2026-12-05',
  })
  @ApiResponse({
    status: 200,
    description: 'Availability retrieved successfully',
  })
  @ApiResponse({
    status: 400,
    description: 'Invalid date range',
  })
  async getHotelAvailability(
    @Param('id') hotelId: string,
    @Query('start') start: string,
    @Query('end') end: string,
    @CurrentUser() user: AuthUser,
  ) {
    assertModeratorOf(
      user,
      ProviderType.HOTEL,
      hotelId,
    );

    return this.hotelsService.getHotelAvailability(
      hotelId,
      start,
      end,
    );
  }

  // =====================================
  // HTL-04: CREATE ROOM AVAILABILITY
  // ASSIGNED HOTEL MODERATOR
  // =====================================

  @Roles(Role.HOTEL_MODERATOR)
  @Post(':id/rooms/:roomId/availability')
  @ApiOperation({
    summary: 'HTL-04: Create room availability',
  })
  @ApiParam({
    name: 'id',
    description: 'MongoDB hotel ID',
  })
  @ApiParam({
    name: 'roomId',
    description: 'MongoDB room ID',
  })
  @ApiBody({
    type: CreateRoomAvailabilityDto,
  })
  @ApiResponse({
    status: 201,
    description: 'Availability created successfully',
  })
  @ApiResponse({
    status: 409,
    description: 'Overlapping or conflicting availability',
  })
  async createRoomAvailability(
    @Param('id') hotelId: string,
    @Param('roomId') roomId: string,
    @Body() dto: CreateRoomAvailabilityDto,
    @CurrentUser() user: AuthUser,
  ) {
    assertModeratorOf(
      user,
      ProviderType.HOTEL,
      hotelId,
    );

    return this.hotelsService.createRoomAvailability(
      hotelId,
      roomId,
      dto,
    );
  }

  // =====================================
  // HTL-04: UPDATE ROOM AVAILABILITY
  // ASSIGNED HOTEL MODERATOR
  // =====================================

  @Roles(Role.HOTEL_MODERATOR)
  @Patch(':id/rooms/:roomId/availability/:availabilityId')
  @ApiOperation({
    summary: 'HTL-04: Update room availability',
  })
  @ApiParam({
    name: 'id',
    description: 'MongoDB hotel ID',
  })
  @ApiParam({
    name: 'roomId',
    description: 'MongoDB room ID',
  })
  @ApiParam({
    name: 'availabilityId',
    description: 'MongoDB availability ID',
  })
  @ApiBody({
    type: UpdateRoomAvailabilityDto,
  })
  @ApiResponse({
    status: 200,
    description: 'Availability updated successfully',
  })
  @ApiResponse({
    status: 409,
    description: 'Availability update conflicts with existing records',
  })
  async updateRoomAvailability(
    @Param('id') hotelId: string,
    @Param('roomId') roomId: string,
    @Param('availabilityId') availabilityId: string,
    @Body() dto: UpdateRoomAvailabilityDto,
    @CurrentUser() user: AuthUser,
  ) {
    assertModeratorOf(
      user,
      ProviderType.HOTEL,
      hotelId,
    );

    return this.hotelsService.updateRoomAvailability(
      hotelId,
      roomId,
      availabilityId,
      dto,
    );
  }

  // =====================================
  // HTL-04: DELETE ROOM AVAILABILITY
  // ASSIGNED HOTEL MODERATOR
  // =====================================

  @Roles(Role.HOTEL_MODERATOR)
  @Delete(':id/rooms/:roomId/availability/:availabilityId')
  @ApiOperation({
    summary: 'HTL-04: Delete room availability',
  })
  @ApiParam({
    name: 'id',
    description: 'MongoDB hotel ID',
  })
  @ApiParam({
    name: 'roomId',
    description: 'MongoDB room ID',
  })
  @ApiParam({
    name: 'availabilityId',
    description: 'MongoDB availability ID',
  })
  @ApiResponse({
    status: 200,
    description: 'Availability deleted successfully',
  })
  async deleteRoomAvailability(
    @Param('id') hotelId: string,
    @Param('roomId') roomId: string,
    @Param('availabilityId') availabilityId: string,
    @CurrentUser() user: AuthUser,
  ) {
    assertModeratorOf(
      user,
      ProviderType.HOTEL,
      hotelId,
    );

    return this.hotelsService.deleteRoomAvailability(
      hotelId,
      roomId,
      availabilityId,
    );
  }

  // =====================================
  // HTL-09 / HTL-10: GET HOTEL POLICIES
  // PUBLIC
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

  // =====================================
  // HTL-09 / HTL-10: UPDATE HOTEL POLICIES
  // ASSIGNED HOTEL MODERATOR
  // =====================================

  @Roles(Role.HOTEL_MODERATOR)
  @Patch(':id/policies')
  @ApiOperation({
    summary: 'HTL-09/10: Update hotel policies',
  })
  @ApiParam({
    name: 'id',
    description: 'MongoDB hotel ID',
  })
  @ApiBody({
    type: UpdateHotelPolicyDto,
  })
  @ApiResponse({
    status: 200,
    description: 'Hotel policies updated successfully',
  })
  @ApiResponse({
    status: 403,
    description: 'Not assigned to this hotel',
  })
  async updateHotelPolicies(
    @Param('id') hotelId: string,
    @Body() dto: UpdateHotelPolicyDto,
    @CurrentUser() user: AuthUser,
  ) {
    assertModeratorOf(
      user,
      ProviderType.HOTEL,
      hotelId,
    );

    return this.hotelsService.updateHotelPolicy(
      hotelId,
      dto,
    );
  }

  // =====================================
  // HTL-22: GET HOTEL RESERVATIONS
  // ASSIGNED MODERATOR OR ADMIN
  // =====================================

  @Roles(Role.HOTEL_MODERATOR, Role.ADMIN)
  @Get(':id/reservations')
  @ApiOperation({
    summary: 'HTL-22: Get hotel reservations',
    description:
      'Accessible to the assigned hotel moderator or a platform administrator.',
  })
  @ApiParam({
    name: 'id',
    description: 'MongoDB hotel ID',
  })
  @ApiQuery({
    name: 'page',
    required: false,
    description: 'Page number (10 reservations per page)',
  })
  @ApiQuery({
    name: 'status',
    required: false,
    enum: BookingStatus,
    description: 'Only reservations with this status',
  })
  @ApiResponse({
    status: 200,
    description: 'Hotel reservations retrieved successfully',
  })
  @ApiResponse({
    status: 403,
    description: 'Not authorized to view hotel reservations',
  })
  async getHotelReservations(
    @Param('id') hotelId: string,
    @CurrentUser() user: AuthUser,
    @Query('page') page?: string,
    @Query('status') status?: string,
  ) {
    assertModeratorOf(
      user,
      ProviderType.HOTEL,
      hotelId,
      { allowAdmin: true },
    );

    const pageNumber = page === undefined || page === '' ? 1 : Number(page);
    if (!Number.isInteger(pageNumber) || pageNumber < 1) {
      throw new BadRequestException('page must be a whole number of at least 1');
    }
    if (
      status &&
      !(Object.values(BookingStatus) as string[]).includes(status)
    ) {
      throw new BadRequestException(
        `status must be one of: ${Object.values(BookingStatus).join(', ')}`,
      );
    }

    return this.hotelsService.getHotelReservations(
      hotelId,
      pageNumber,
      (status || undefined) as BookingStatus | undefined,
    );
  }
}
