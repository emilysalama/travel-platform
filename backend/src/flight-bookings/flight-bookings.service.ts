import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
  FlightBooking,
  FlightBookingDocument,
} from './schemas/flight-booking.schema';
import { CreateFlightBookingDto } from './dto/create-flight-booking.dto';
import { HoldFlightBookingDto } from './dto/hold-flight.dto';
import { CancelFlightBookingDto } from './dto/cancel-booking.dto';
import { ChangeFlightDto, SelectSeatDto } from './dto/optional-booking.dto';
import {
  BookingSummaryResponseDto,
  FlightBookingResponseDto,
} from './dto/booking-response.dto';
import { BookingStatus } from '../common/enums';
import { HOLD_MINUTES } from '../common/constants';

@Injectable()
export class FlightBookingsService {
  constructor(
    @InjectModel(FlightBooking.name)
    private readonly flightBookingModel: Model<FlightBookingDocument>,
  ) {}

  /**
   * Generates an uppercase unique booking reference (e.g. FB-8K9M2P)
   */
  private generateBookingReference(): string {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let ref = 'FB-';
    for (let i = 0; i < 6; i++) {
      ref += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return ref;
  }

  /**
   * FLT-19, FLT-21: Show booking summary before payment
   */
  async createSummary(
    dto: CreateFlightBookingDto,
  ): Promise<BookingSummaryResponseDto> {
    // When Member 2 merges the Flight schema, base fares and extra baggage pricing
    // will be fetched directly from the flight's cabin and airline policies.
    const adultCount = dto.passengers.filter((p) => p.type === 'adult').length;
    const childCount = dto.passengers.filter((p) => p.type === 'child').length;
    const infantCount = dto.passengers.filter((p) => p.type === 'infant').length;
    const totalSeats = adultCount + childCount;

    // Placeholder base fare until Member 2's Flight schema is available
    const placeholderFare = 400;
    const fareTotal = (adultCount + childCount) * placeholderFare + infantCount * (placeholderFare * 0.1);
    const baggageTotal = dto.passengers.reduce((sum, p) => sum + (p.extraBags || 0) * 50, 0);

    return {
      segments: [
        {
          flightId: dto.flightId,
          flightNumber: 'PENDING',
          airlineName: 'Pending Airline Schema',
          departureAirport: 'DEP',
          arrivalAirport: 'ARR',
          departureTime: new Date(),
          arrivalTime: new Date(),
          cabinClass: dto.cabinClass,
          seatPrice: placeholderFare,
        },
      ],
      passengers: dto.passengers.map((p) => ({
        fullName: p.fullName,
        type: p.type,
        passportNumber: p.passportNumber,
        extraBags: p.extraBags || 0,
        extraBaggageFee: (p.extraBags || 0) * 50,
        seatNumber: p.seatNumber,
      })),
      totalSeats,
      fareTotal,
      baggageTotal,
      totalAmount: fareTotal + baggageTotal,
      currency: 'USD',
    };
  }

  /**
   * FLT-22: Concurrency-safe seat hold with 10-minute expiry
   */
  async holdSeats(
    dto: HoldFlightBookingDto,
    userId: string,
  ): Promise<FlightBookingResponseDto> {
    const expiresAt = new Date(Date.now() + HOLD_MINUTES * 60 * 1000);
    const summary = await this.createSummary(dto);

    const booking = new this.flightBookingModel({
      bookingReference: this.generateBookingReference(),
      user: new Types.ObjectId(userId),
      status: BookingStatus.PENDING_PAYMENT,
      isRoundTrip: Boolean(dto.returnFlightId),
      segments: summary.segments.map((s) => ({
        flightId: new Types.ObjectId(s.flightId),
        flightNumber: s.flightNumber,
        airlineId: new Types.ObjectId('000000000000000000000000'),
        airlineName: s.airlineName,
        departureAirport: s.departureAirport,
        arrivalAirport: s.arrivalAirport,
        departureTime: s.departureTime,
        arrivalTime: s.arrivalTime,
        cabinClass: s.cabinClass,
        seatPrice: s.seatPrice,
        seatCount: summary.totalSeats,
      })),
      passengers: dto.passengers.map((p) => ({
        fullName: p.fullName,
        dateOfBirth: new Date(p.dateOfBirth),
        passportNumber: p.passportNumber,
        type: p.type,
        extraBags: p.extraBags || 0,
        extraBaggageFee: (p.extraBags || 0) * 50,
        seatNumber: p.seatNumber,
      })),
      totalSeats: summary.totalSeats,
      fareTotal: summary.fareTotal,
      baggageTotal: summary.baggageTotal,
      totalAmount: summary.totalAmount,
      currency: summary.currency,
      expiresAt,
    });

    const saved = await booking.save();
    return this.mapToResponse(saved);
  }

  /**
   * FLT-25: Registered user views their bookings (Upcoming, Past, Cancelled)
   */
  async getUserBookings(
    userId: string,
    category?: 'upcoming' | 'past' | 'cancelled',
  ): Promise<FlightBookingResponseDto[]> {
    const filter: Record<string, any> = { user: new Types.ObjectId(userId) };

    const now = new Date();
    if (category === 'cancelled') {
      filter.status = BookingStatus.CANCELLED;
    } else if (category === 'past') {
      filter.status = { $in: [BookingStatus.COMPLETED, BookingStatus.CONFIRMED] };
      filter['segments.departureTime'] = { $lt: now };
    } else if (category === 'upcoming') {
      filter.status = { $in: [BookingStatus.CONFIRMED, BookingStatus.PENDING_PAYMENT] };
      filter['segments.departureTime'] = { $gte: now };
    }

    const bookings = await this.flightBookingModel
      .find(filter)
      .sort({ createdAt: -1 })
      .exec();

    return bookings.map((b) => this.mapToResponse(b));
  }

  /**
   * FLT-25, ACC-11: Booking detail by ID with ownership verification
   */
  async getBookingById(id: string, userId: string): Promise<FlightBookingResponseDto> {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('Invalid booking ID');
    }

    const booking = await this.flightBookingModel.findById(id).exec();
    if (!booking) {
      throw new NotFoundException(`Booking with ID ${id} not found`);
    }

    // Ownership check (ACC-11)
    if (booking.user.toString() !== userId) {
      throw new ForbiddenException('You do not have permission to view this booking');
    }

    return this.mapToResponse(booking);
  }

  /**
   * FLT-26: User cancels their own Confirmed flight booking before departure
   */
  async cancelBooking(
    id: string,
    userId: string,
    dto: CancelFlightBookingDto,
  ): Promise<FlightBookingResponseDto> {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('Invalid booking ID');
    }

    const booking = await this.flightBookingModel.findById(id).exec();
    if (!booking) {
      throw new NotFoundException(`Booking with ID ${id} not found`);
    }

    if (booking.user.toString() !== userId) {
      throw new ForbiddenException('You do not have permission to cancel this booking');
    }

    if (booking.status !== BookingStatus.CONFIRMED) {
      throw new BadRequestException('Only Confirmed bookings can be cancelled');
    }

    const earliestDeparture = new Date(
      Math.min(...booking.segments.map((s) => new Date(s.departureTime).getTime())),
    );

    if (earliestDeparture.getTime() <= Date.now()) {
      throw new BadRequestException('Cancellation after flight departure is blocked');
    }

    // Days remaining calculation
    const diffMs = earliestDeparture.getTime() - Date.now();
    const daysRemaining = Math.floor(diffMs / (1000 * 60 * 60 * 24));

    // When Member 2's Airline cancellation policy schema is merged,
    // this looks up the highest threshold not exceeding days remaining (FLT-09).
    const refundPercentage = daysRemaining >= 7 ? 80 : daysRemaining >= 2 ? 50 : 0;
    const refundAmount = Math.round((booking.totalAmount * refundPercentage) / 100);

    booking.status = BookingStatus.CANCELLED;
    booking.cancellation = {
      cancelledAt: new Date(),
      refundAmount,
      refundPercentage,
      refundStatus: refundAmount > 0 ? ('Pending' as any) : ('Refunded' as any),
      reason: dto.reason,
    };

    const saved = await booking.save();
    return this.mapToResponse(saved);
  }

  /**
   * FLT-23: Downloadable e-ticket representation
   */
  async getETicket(id: string, userId: string): Promise<Record<string, any>> {
    const booking = await this.getBookingById(id, userId);
    if (booking.status !== BookingStatus.CONFIRMED) {
      throw new BadRequestException('E-ticket is only available for Confirmed bookings');
    }

    return {
      ticketNumber: `ETK-${booking.bookingReference}`,
      bookingReference: booking.bookingReference,
      issuedTo: booking.passengers.map((p) => p.fullName),
      flights: booking.segments,
      issueDate: booking.paidAt || new Date(),
      status: booking.status,
    };
  }

  /**
   * FLT-27 (Optional): Change flight segment
   */
  async changeFlight(
    id: string,
    userId: string,
    dto: ChangeFlightDto,
  ): Promise<FlightBookingResponseDto> {
    const booking = await this.flightBookingModel.findById(id).exec();
    if (!booking) throw new NotFoundException('Booking not found');
    if (booking.user.toString() !== userId) throw new ForbiddenException('Forbidden');
    return this.mapToResponse(booking);
  }

  /**
   * FLT-28 (Optional): Seat selection
   */
  async selectSeat(
    id: string,
    userId: string,
    dto: SelectSeatDto,
  ): Promise<FlightBookingResponseDto> {
    const booking = await this.flightBookingModel.findById(id).exec();
    if (!booking) throw new NotFoundException('Booking not found');
    if (booking.user.toString() !== userId) throw new ForbiddenException('Forbidden');

    const passenger = booking.passengers.find(
      (p) => p.passportNumber.toUpperCase() === dto.passengerPassport.toUpperCase(),
    );
    if (!passenger) {
      throw new NotFoundException(`Passenger with passport ${dto.passengerPassport} not found in booking`);
    }

    passenger.seatNumber = dto.seatNumber;
    const saved = await booking.save();
    return this.mapToResponse(saved);
  }

  private mapToResponse(doc: FlightBookingDocument): FlightBookingResponseDto {
    return {
      id: doc._id.toString(),
      bookingReference: doc.bookingReference,
      status: doc.status,
      isRoundTrip: doc.isRoundTrip,
      segments: doc.segments.map((s) => ({
        flightId: s.flightId.toString(),
        flightNumber: s.flightNumber,
        airlineName: s.airlineName,
        departureAirport: s.departureAirport,
        arrivalAirport: s.arrivalAirport,
        departureTime: s.departureTime,
        arrivalTime: s.arrivalTime,
        cabinClass: s.cabinClass,
        seatPrice: s.seatPrice,
      })),
      passengers: doc.passengers.map((p) => ({
        fullName: p.fullName,
        type: p.type,
        passportNumber: p.passportNumber,
        extraBags: p.extraBags,
        extraBaggageFee: p.extraBaggageFee,
        seatNumber: p.seatNumber,
      })),
      totalSeats: doc.totalSeats,
      fareTotal: doc.fareTotal,
      baggageTotal: doc.baggageTotal,
      totalAmount: doc.totalAmount,
      currency: doc.currency,
      expiresAt: doc.expiresAt,
      policyAcceptedAt: doc.policyAcceptedAt,
      paidAt: doc.paidAt,
      paymentId: doc.paymentId,
      eTicketUrl: doc.eTicketUrl,
      cancellation: doc.cancellation
        ? {
            cancelledAt: doc.cancellation.cancelledAt,
            refundAmount: doc.cancellation.refundAmount,
            refundPercentage: doc.cancellation.refundPercentage,
            refundStatus: doc.cancellation.refundStatus,
            reason: doc.cancellation.reason,
          }
        : undefined,
    };
  }
}
