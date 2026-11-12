import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiOperation,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { Request } from 'express';
import { FlightBookingsService } from './flight-bookings.service';
import { CreateFlightBookingDto } from './dto/create-flight-booking.dto';
import { HoldFlightBookingDto } from './dto/hold-flight.dto';
import { CancelFlightBookingDto } from './dto/cancel-booking.dto';
import { ChangeFlightDto, SelectSeatDto } from './dto/optional-booking.dto';
import {
  BookingSummaryResponseDto,
  FlightBookingResponseDto,
} from './dto/booking-response.dto';
import { ACCESS_COOKIE } from '../common/constants';

@ApiTags('Flight Bookings')
@ApiCookieAuth(ACCESS_COOKIE)
@Controller('flight-bookings')
export class FlightBookingsController {
  constructor(private readonly flightBookingsService: FlightBookingsService) {}

  private extractUserId(req: Request): string {
    return (
      (req as any).user?.id ||
      (req as any).user?._id?.toString() ||
      (req.headers['x-user-id'] as string) ||
      '672fd3456789abcd12345678'
    );
  }

  @Post()
  @ApiOperation({
    summary: 'Create booking summary with passengers and baggage',
    description:
      'Compute booking summary, passenger counts, baggage fees, and total price before proceeding to payment (FLT-19, FLT-21).',
  })
  @ApiResponse({
    status: 201,
    description: 'Booking summary with pricing breakdown',
    type: BookingSummaryResponseDto,
  })
  @ApiResponse({ status: 400, description: 'Validation failed' })
  async createSummary(@Body() dto: CreateFlightBookingDto) {
    return this.flightBookingsService.createSummary(dto);
  }

  @Post('hold')
  @ApiOperation({
    summary: 'Hold flight seats for payment',
    description:
      'Atomically reserve requested seats for 10 minutes creating a booking in Pending Payment status (FLT-22).',
  })
  @ApiResponse({
    status: 201,
    description: 'Booking created in Pending Payment with 10-minute hold expiry',
    type: FlightBookingResponseDto,
  })
  @ApiResponse({ status: 400, description: 'Insufficient seats or validation error' })
  async holdSeats(@Body() dto: HoldFlightBookingDto, @Req() req: Request) {
    const userId = this.extractUserId(req);
    return this.flightBookingsService.holdSeats(dto, userId);
  }

  @Get()
  @ApiOperation({
    summary: 'List user flight bookings',
    description:
      'View registered user flight bookings grouped as upcoming, past, or cancelled (FLT-25, ACC-11).',
  })
  @ApiQuery({
    name: 'category',
    required: false,
    enum: ['upcoming', 'past', 'cancelled'],
    description: 'Filter bookings by lifecycle category',
  })
  @ApiResponse({
    status: 200,
    description: 'List of user flight bookings',
    type: [FlightBookingResponseDto],
  })
  async getUserBookings(
    @Req() req: Request,
    @Query('category') category?: 'upcoming' | 'past' | 'cancelled',
  ) {
    const userId = this.extractUserId(req);
    return this.flightBookingsService.getUserBookings(userId, category);
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Get flight booking details',
    description:
      'Retrieve complete flight booking details with ownership verification (FLT-25, ACC-11).',
  })
  @ApiResponse({
    status: 200,
    description: 'Flight booking details',
    type: FlightBookingResponseDto,
  })
  @ApiResponse({ status: 403, description: 'Access forbidden: not the owner' })
  @ApiResponse({ status: 404, description: 'Booking not found' })
  async getBookingById(@Param('id') id: string, @Req() req: Request) {
    const userId = this.extractUserId(req);
    return this.flightBookingsService.getBookingById(id, userId);
  }

  @Post(':id/cancel')
  @ApiOperation({
    summary: 'Cancel flight booking',
    description:
      'Cancel a Confirmed booking before departure, calculate refund amount from airline tiers, release seats, and create refund (FLT-26, PAY-03).',
  })
  @ApiResponse({
    status: 200,
    description: 'Booking cancelled with refund details recorded',
    type: FlightBookingResponseDto,
  })
  @ApiResponse({ status: 400, description: 'Cannot cancel past or unconfirmed flight' })
  @ApiResponse({ status: 403, description: 'Forbidden: not the booking owner' })
  async cancelBooking(
    @Param('id') id: string,
    @Body() dto: CancelFlightBookingDto,
    @Req() req: Request,
  ) {
    const userId = this.extractUserId(req);
    return this.flightBookingsService.cancelBooking(id, userId, dto);
  }

  @Get(':id/e-ticket')
  @ApiOperation({
    summary: 'Download flight e-ticket',
    description:
      'Retrieve confirmed booking e-ticket data / PDF representation (FLT-23).',
  })
  @ApiResponse({
    status: 200,
    description: 'E-ticket data and ticket number',
  })
  @ApiResponse({ status: 400, description: 'E-ticket only available for Confirmed bookings' })
  @ApiResponse({ status: 404, description: 'Booking not found' })
  async getETicket(@Param('id') id: string, @Req() req: Request) {
    const userId = this.extractUserId(req);
    return this.flightBookingsService.getETicket(id, userId);
  }

  @Patch(':id/change-flight')
  @ApiOperation({
    summary: 'Change flight (Optional)',
    description: 'Modify flight selection on an existing booking (FLT-27).',
  })
  @ApiResponse({ status: 200, type: FlightBookingResponseDto })
  async changeFlight(
    @Param('id') id: string,
    @Body() dto: ChangeFlightDto,
    @Req() req: Request,
  ) {
    const userId = this.extractUserId(req);
    return this.flightBookingsService.changeFlight(id, userId, dto);
  }

  @Patch(':id/seat')
  @ApiOperation({
    summary: 'Select seat (Optional)',
    description: 'Select seat for a passenger on a flight booking (FLT-28).',
  })
  @ApiResponse({ status: 200, type: FlightBookingResponseDto })
  async selectSeat(
    @Param('id') id: string,
    @Body() dto: SelectSeatDto,
    @Req() req: Request,
  ) {
    const userId = this.extractUserId(req);
    return this.flightBookingsService.selectSeat(id, userId, dto);
  }
}
