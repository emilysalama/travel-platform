import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  StreamableFile,
} from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiOperation,
  ApiProduces,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { FlightBookingsService } from './flight-bookings.service';
import { FlightChangeService } from './flight-change.service';
import { CreateFlightBookingDto } from './dto/create-flight-booking.dto';
import { HoldFlightBookingDto } from './dto/hold-flight.dto';
import { CancelFlightBookingDto } from './dto/cancel-booking.dto';
import { ChangeFlightDto, SelectSeatDto } from './dto/optional-booking.dto';
import {
  BookingSummaryResponseDto,
  FlightBookingResponseDto,
} from './dto/booking-response.dto';
import { ACCESS_COOKIE } from '../common/constants';
import { Role } from '../common/enums';
import { CurrentUser, Roles } from '../auth/decorators';
import type { AuthUser } from '../auth/auth-user.interface';

@ApiTags('Flight Bookings')
@ApiCookieAuth(ACCESS_COOKIE)
@Controller('flight-bookings')
export class FlightBookingsController {
  constructor(
    private readonly flightBookingsService: FlightBookingsService,
    private readonly flightChangeService: FlightChangeService,
  ) {}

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
  @Roles(Role.USER)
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
  async holdSeats(
    @Body() dto: HoldFlightBookingDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.flightBookingsService.holdSeats(dto, user.id);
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
    @CurrentUser() user: AuthUser,
    @Query('category') category?: 'upcoming' | 'past' | 'cancelled',
  ) {
    return this.flightBookingsService.getUserBookings(user.id, category);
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
  async getBookingById(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.flightBookingsService.getBookingById(id, user);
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
    @CurrentUser() user: AuthUser,
  ) {
    return this.flightBookingsService.cancelBooking(id, user, dto);
  }

  @Get(':id/e-ticket')
  @ApiOperation({
    summary: 'Get flight e-ticket data (FLT-23)',
    description:
      'E-ticket data of a Confirmed or Completed booking (FLT-23). The PDF file is at GET /api/flight-bookings/:id/e-ticket/pdf.',
  })
  @ApiResponse({
    status: 200,
    description: 'E-ticket data and ticket number',
  })
  @ApiResponse({ status: 400, description: 'E-ticket only available for Confirmed or Completed bookings' })
  @ApiResponse({ status: 404, description: 'Booking not found' })
  async getETicket(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.flightBookingsService.getETicket(id, user);
  }

  @Get(':id/e-ticket/pdf')
  @ApiOperation({
    summary: 'Download the e-ticket as a PDF file (FLT-23)',
    description:
      'Confirmed or Completed bookings of the logged-in user. Flight times are in each airport\'s local time zone (GEN-06).',
  })
  @ApiProduces('application/pdf')
  @ApiResponse({ status: 200, description: 'PDF file (attachment)' })
  @ApiResponse({ status: 400, description: 'E-ticket only available for Confirmed or Completed bookings' })
  @ApiResponse({ status: 404, description: 'Booking not found' })
  async getETicketPdf(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    const { filename, pdf } = await this.flightBookingsService.getETicketPdf(id, user);
    return new StreamableFile(pdf, {
      type: 'application/pdf',
      disposition: `attachment; filename="${filename}"`,
      length: pdf.length,
    });
  }

  @Get(':id/change-options')
  @ApiOperation({
    summary: 'List eligible alternative flights for changing a Confirmed booking (FLT-27)',
    description:
      'Returns future Scheduled flights on the same route with enough seats in the booking cabin and computed fare differences.',
  })
  @ApiQuery({ name: 'date', required: false, description: 'Optional YYYY-MM-DD departure date filter' })
  @ApiQuery({ name: 'segmentIndex', required: false, description: 'Segment index (0 = outbound, 1 = return)' })
  async getChangeOptions(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
    @Query('date') date?: string,
    @Query('segmentIndex') segmentIndex?: string,
  ) {
    const parsedIndex =
      segmentIndex !== undefined && segmentIndex !== ''
        ? Number.parseInt(segmentIndex, 10)
        : 0;
    return this.flightChangeService.getChangeOptions(id, user, {
      date,
      segmentIndex: Number.isNaN(parsedIndex) ? 0 : parsedIndex,
    });
  }

  @Patch(':id/change-flight')
  @ApiOperation({
    summary: 'Change flight on a Confirmed booking (FLT-27)',
    description:
      'Changes a Confirmed flight booking to another future Scheduled flight on the same route, handling Stripe fare difference payment or partial refund.',
  })
  async changeFlight(
    @Param('id') id: string,
    @Body() dto: ChangeFlightDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.flightChangeService.changeFlight(id, user, dto);
  }

  @Get(':id/seats')
  @ApiOperation({
    summary: 'Get occupied seats for a flight booking (FLT-28)',
    description: 'Returns cabin seat capacity, occupied seats, and current booking seat assignments.',
  })
  async getOccupiedSeats(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.flightBookingsService.getOccupiedSeats(id, user);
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
    @CurrentUser() user: AuthUser,
  ) {
    return this.flightBookingsService.selectSeat(id, user, dto);
  }
}
