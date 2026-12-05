import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiConflictResponse,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiParam,
  ApiProduces,
  ApiQuery,
  ApiNotFoundResponse,
  ApiOperation,
  ApiResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { ACCESS_COOKIE } from '../common/constants';
import { Role } from '../common/enums';
import { CurrentUser, Public, Roles } from '../auth/decorators';
import type { AuthUser } from '../auth/auth-user.interface';
import { CreateFlightDto } from './dto/create-flight.dto';
import { FlightsService } from './flights.service';
import { FlightCancellationService } from './flight-cancellation.service';
import { SearchFlightsDto } from './dto/search-flights.dto';
import { FlightDetailsResponseDto } from './dto/flight-response.dto';
import { SetFlightCabinsDto } from './dto/set-flight-cabins.dto';
import { SetFlightCancellationPolicyDto } from './dto/set-flight-cancellation-policy.dto';
import { SetFlightBaggagePolicyDto } from './dto/set-flight-baggage-policy.dto';
import { FlightBookingsQueryDto } from './dto/flight-bookings-query.dto';
import { FlightAirlineBookingsService } from './flight-airline-bookings.service';
import { FlightBookingsListResponseDto } from './dto/flight-bookings-response.dto';
import type { Response } from 'express';
import { UpdateScheduledFlightDto } from './dto/update-scheduled-flight.dto';
import { FlightScheduleService } from './flight-schedule.service';
import { ListAirlineFlightsQueryDto } from './dto/list-airline-flights-query.dto';
import { AirlineFlightListResponseDto } from './dto/airline-flight-list-response.dto';

@ApiTags('Flights')
@Controller('flights')
export class FlightsController {
  constructor(
    private readonly flightsService: FlightsService,
    private readonly airlineBookingsService: FlightAirlineBookingsService,
    private readonly flightScheduleService: FlightScheduleService,
    private readonly flightCancellationService: FlightCancellationService,
  ) {}

  @Post()
  @Roles(Role.AIRLINE_MODERATOR)
  @ApiCookieAuth(ACCESS_COOKIE)
  @ApiOperation({
    summary: 'Create a flight for the moderator’s airline (FLT-03)',
  })
  @ApiCreatedResponse({
    description: 'Flight created with times stored in UTC',
  })
  @ApiBadRequestResponse({
    description: 'Invalid airports, times, or chronology',
  })
  @ApiConflictResponse({
    description: 'Flight number already used for that local date',
  })
  @ApiNotFoundResponse({ description: 'Assigned airline not found' })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({
    description: 'Only the assigned airline moderator may create flights',
  })
  create(@Body() dto: CreateFlightDto, @CurrentUser() user: AuthUser) {
    // The airline is derived from the authenticated user, never from the body.
    return this.flightsService.createFlight(dto, user);
  }

  @Patch(':id/cancel')
  @Roles(Role.AIRLINE_MODERATOR)
  @ApiCookieAuth(ACCESS_COOKIE)
  @ApiOperation({ summary: 'Cancel a Scheduled flight (FLT-06)' })
  @ApiParam({ name: 'id', description: 'Flight ObjectId' })
  @ApiOkResponse({ description: 'Flight cancellation completed' })
  @ApiBadRequestResponse({
    description: 'Only Scheduled flights can be cancelled',
  })
  @ApiConflictResponse({ description: 'Flight status changed concurrently' })
  @ApiNotFoundResponse({ description: 'Flight not found' })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({
    description: 'Only the owning airline moderator may cancel this flight',
  })
  cancelFlight(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.flightCancellationService.cancelFlight(id, user);
  }
  @Patch(':id/cabins')
  @Roles(Role.AIRLINE_MODERATOR)
  @ApiCookieAuth(ACCESS_COOKIE)
  @ApiOperation({
    summary: 'Configure flight cabin inventory and pricing (FLT-04)',
  })
  @ApiParam({ name: 'id', description: 'Flight ObjectId' })
  @ApiBody({ type: SetFlightCabinsDto })
  @ApiOkResponse({ description: 'Flight cabin inventory configured' })
  @ApiBadRequestResponse({
    description: 'Invalid cabin details',
  })
  @ApiConflictResponse({
    description:
      'Cabin inventory is already configured or changed concurrently',
  })
  @ApiNotFoundResponse({ description: 'Flight not found' })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({
    description: 'Only the owning airline moderator may configure cabins',
  })
  configureCabins(
    @Param('id') id: string,
    @Body() dto: SetFlightCabinsDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.flightsService.configureFlightCabins(id, dto, user);
  }

  @Patch(':id/cancellation-policy')
  @Roles(Role.AIRLINE_MODERATOR)
  @ApiCookieAuth(ACCESS_COOKIE)
  @ApiOperation({ summary: 'Set cancellation refund tiers (FLT-09)' })
  @ApiParam({ name: 'id', description: 'Flight ObjectId' })
  @ApiBody({ type: SetFlightCancellationPolicyDto })
  @ApiOkResponse({ description: 'Cancellation policy updated' })
  @ApiBadRequestResponse({
    description:
      'Invalid or duplicate cancellation tiers or flight is not editable',
  })
  @ApiNotFoundResponse({ description: 'Flight not found' })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({
    description: 'Only the assigned airline moderator may manage this flight',
  })
  setCancellationPolicy(
    @Param('id') id: string,
    @Body() dto: SetFlightCancellationPolicyDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.flightsService.setFlightCancellationPolicy(id, dto, user);
  }

  @Patch(':id/baggage-policy')
  @Roles(Role.AIRLINE_MODERATOR)
  @ApiCookieAuth(ACCESS_COOKIE)
  @ApiOperation({ summary: 'Set the flight extra-baggage policy (FLT-08)' })
  @ApiParam({ name: 'id', description: 'Flight ObjectId' })
  @ApiBody({ type: SetFlightBaggagePolicyDto })
  @ApiOkResponse({ description: 'Flight baggage policy updated' })
  @ApiBadRequestResponse({ description: 'Invalid flight ID or baggage policy' })
  @ApiNotFoundResponse({ description: 'Flight not found' })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({
    description: 'Only the owning airline moderator may update this policy',
  })
  setBaggagePolicy(
    @Param('id') id: string,
    @Body() dto: SetFlightBaggagePolicyDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.flightsService.updateFlightBaggagePolicy(id, dto, user);
  }

  @Get(':id/bookings/export')
  @Roles(Role.AIRLINE_MODERATOR)
  @ApiCookieAuth(ACCESS_COOKIE)
  @ApiOperation({ summary: 'Export a flight passenger list as CSV (FLT-29)' })
  @ApiParam({ name: 'id', description: 'Flight ObjectId' })
  @ApiProduces('text/csv')
  @ApiOkResponse({
    description: 'CSV passenger list',
    schema: { type: 'string', format: 'binary' },
  })
  @ApiBadRequestResponse({ description: 'Invalid flight ID' })
  @ApiNotFoundResponse({ description: 'Flight not found' })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({
    description: 'Only the owning airline moderator may export this flight',
  })
  async exportFlightBookings(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
    @Res({ passthrough: true }) response: Response,
  ) {
    const csv = await this.airlineBookingsService.exportFlightBookings(
      id,
      user,
    );
    response.set({
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="flight-${id}-passengers.csv"`,
    });
    return csv;
  }

  @Get(':id/bookings')
  @Roles(Role.AIRLINE_MODERATOR)
  @ApiCookieAuth(ACCESS_COOKIE)
  @ApiOperation({
    summary: 'List bookings and remaining seats for a flight (FLT-29)',
  })
  @ApiParam({ name: 'id', description: 'Flight ObjectId' })
  @ApiQuery({ name: 'page', required: false, type: Number, minimum: 1 })
  @ApiOkResponse({
    description: 'Paginated flight bookings and remaining cabin seats',
    type: FlightBookingsListResponseDto,
  })
  @ApiBadRequestResponse({ description: 'Invalid flight ID or page' })
  @ApiNotFoundResponse({ description: 'Flight not found' })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({
    description: 'Only the owning airline moderator may list this flight',
  })
  listFlightBookings(
    @Param('id') id: string,
    @Query() query: FlightBookingsQueryDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.airlineBookingsService.listFlightBookings(id, query.page, user);
  }

  @Patch(':id/schedule')
  @Roles(Role.AIRLINE_MODERATOR)
  @ApiCookieAuth(ACCESS_COOKIE)
  @ApiOperation({ summary: 'Edit a Scheduled flight (FLT-05)' })
  @ApiParam({ name: 'id', description: 'Flight ObjectId' })
  @ApiBody({ type: UpdateScheduledFlightDto })
  @ApiOkResponse({
    description: 'Scheduled flight updated',
    type: FlightDetailsResponseDto,
  })
  @ApiBadRequestResponse({
    description:
      'Invalid or disallowed schedule, airport, cabin, or seat change',
  })
  @ApiConflictResponse({
    description: 'Flight changed concurrently; reload and retry',
  })
  @ApiNotFoundResponse({ description: 'Flight not found' })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({
    description: 'Only the owning airline moderator may edit this flight',
  })
  updateSchedule(
    @Param('id') id: string,
    @Body() dto: UpdateScheduledFlightDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.flightScheduleService.updateScheduledFlight(id, dto, user);
  }

  // Declared before @Get(':id') so "mine" is not read as a flight id.
  @Get('mine')
  @Roles(Role.AIRLINE_MODERATOR)
  @ApiCookieAuth(ACCESS_COOKIE)
  @ApiOperation({
    summary: 'List the moderator’s own flights (FLT-03, FLT-30)',
    description:
      'Paginated (10 per page), one status at a time (default Scheduled). Scheduled flights are sorted soonest departure first; Departed and Cancelled flights newest first. Local times use each airport’s time zone (GEN-06).',
  })
  @ApiOkResponse({
    description: 'The airline’s flights with local times and seats per cabin',
    type: AirlineFlightListResponseDto,
  })
  @ApiBadRequestResponse({ description: 'Invalid page or status' })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({
    description: 'Only an airline moderator assigned to an airline may list its flights',
  })
  listMyFlights(
    @Query() query: ListAirlineFlightsQueryDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.flightsService.listAirlineFlights(user, query);
  }

  @Public()
  @Get('search')
  @ApiOperation({
    summary: 'Search scheduled flights',
    description:
      'Search one-way or round-trip scheduled flights matching route, travel date, passenger count, cabin class, and price range with sorting and pagination (FLT-11, FLT-12, FLT-15).',
  })
  @ApiResponse({
    status: 200,
    description: 'List of matching flights with pagination metadata',
  })
  async search(@Query() query: SearchFlightsDto) {
    return this.flightsService.searchFlights(query);
  }

  @Public()
  @Get(':id')
  @ApiOperation({
    summary: 'Get flight details',
    description:
      'Retrieve detailed flight information including airline profile, cabin inventory, baggage allowance, and cancellation policy (FLT-17).',
  })
  @ApiResponse({
    status: 200,
    description: 'Detailed flight information',
    type: FlightDetailsResponseDto,
  })
  @ApiResponse({ status: 404, description: 'Flight not found' })
  async getDetails(@Param('id') id: string) {
    return this.flightsService.getFlightById(id);
  }
}
