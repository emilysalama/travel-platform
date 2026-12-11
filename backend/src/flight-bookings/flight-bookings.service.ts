import {
  BadRequestException,
  ConflictException,
  forwardRef,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
  FlightBooking,
  FlightBookingDocument,
} from './schemas/flight-booking.schema';
import { Flight, FlightDocument } from '../flights/schemas/flight.schema';
import { CreateFlightBookingDto } from './dto/create-flight-booking.dto';
import { HoldFlightBookingDto } from './dto/hold-flight.dto';
import { CancelFlightBookingDto } from './dto/cancel-booking.dto';
import { ChangeFlightDto, SelectSeatDto } from './dto/optional-booking.dto';
import {
  BookingSummaryResponseDto,
  FlightBookingResponseDto,
  FlightSegmentSummaryDto,
} from './dto/booking-response.dto';
import { BookingStatus, FlightStatus } from '../common/enums';
import { HOLD_MINUTES } from '../common/constants';
import { assertOwnerOrAdmin } from '../auth/ownership';
import type { AuthUser } from '../auth/auth-user.interface';
import { PassengerType } from './enums/passenger-type.enum';
import { RefundStatus } from './enums/refund-status.enum';
import { calculateRefund } from '../payments/utils/refund-calculator';
import { PaymentsService } from '../payments/payments.service';
import { PaymentBookingType } from '../payments/enums/payment.enums';
import { NotificationsService } from '../notifications/notifications.service';
import { NotificationType } from '../notifications/schemas/notification.schema';
import { Airline, AirlineDocument } from '../airlines/schemas/airline.schema';
import { User, UserDocument } from '../users/schemas/user.schema';
import { assertEmailVerified } from '../auth/email-verification.util';
import { finishedFlightBookingsFilter } from './flight-booking-lifecycle';
import { Airport } from '../reference/schemas/airport.schema';
import { buildPdf, type PdfLine } from '../common/utils/simple-pdf';

@Injectable()
export class FlightBookingsService {
  private readonly logger = new Logger(FlightBookingsService.name);

  constructor(
    @InjectModel(FlightBooking.name)
    private readonly flightBookingModel: Model<FlightBookingDocument>,
    @InjectModel(Flight.name)
    private readonly flightModel: Model<FlightDocument>,
    @Optional() private readonly notificationsService?: NotificationsService,
    @Optional()
    @Inject(forwardRef(() => PaymentsService))
    private readonly paymentsService?: PaymentsService,
    @Optional()
    @InjectModel(Airline.name)
    private readonly airlineModel?: Model<AirlineDocument>,
    @Optional()
    @InjectModel(User.name)
    private readonly userModel?: Model<UserDocument>,
    @Optional()
    @InjectModel(Airport.name)
    private readonly airportModel?: Model<Airport>,
  ) {}

  /**
   * ACC-15: a deactivated airline cannot be booked (existing Confirmed
   * bookings are not affected, this only guards new summaries and holds).
   */
  private async assertAirlineActive(airlineId: Types.ObjectId): Promise<void> {
    if (!this.airlineModel) return;
    const airline = await this.airlineModel
      .findById(airlineId)
      .select('isActive')
      .lean()
      .exec();
    if (airline && airline.isActive === false) {
      throw new BadRequestException(
        'This airline is currently deactivated and cannot be booked',
      );
    }
  }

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
    asOf: Date = new Date(),
  ): Promise<BookingSummaryResponseDto> {
    if (!Types.ObjectId.isValid(dto.flightId)) {
      throw new BadRequestException('Invalid flight ID');
    }

    const outboundFlight = await this.flightModel.findById(dto.flightId).exec();
    if (
      !outboundFlight ||
      outboundFlight.status !== FlightStatus.SCHEDULED ||
      outboundFlight.departureTimeUtc <= asOf
    ) {
      throw new BadRequestException('Outbound flight is not available for booking');
    }
    await this.assertAirlineActive(outboundFlight.airlineId);

    const outboundCabin = outboundFlight.cabins.find(
      (c) => c.cabinClass === dto.cabinClass,
    );
    if (!outboundCabin) {
      throw new BadRequestException(
        `Cabin class '${dto.cabinClass}' not found on flight ${outboundFlight.flightNumber}`,
      );
    }

    let returnFlight: FlightDocument | null = null;
    let returnCabin: any = null;

    if (dto.returnFlightId) {
      if (!Types.ObjectId.isValid(dto.returnFlightId)) {
        throw new BadRequestException('Invalid return flight ID');
      }
      returnFlight = await this.flightModel.findById(dto.returnFlightId).exec();
      if (
        !returnFlight ||
        returnFlight.status !== FlightStatus.SCHEDULED ||
        returnFlight.departureTimeUtc <= asOf
      ) {
        throw new BadRequestException('Return flight is not available for booking');
      }
      await this.assertAirlineActive(returnFlight.airlineId);
      returnCabin = returnFlight.cabins.find(
        (c) => c.cabinClass === dto.cabinClass,
      );
      if (!returnCabin) {
        throw new BadRequestException(
          `Cabin class '${dto.cabinClass}' not found on return flight ${returnFlight.flightNumber}`,
        );
      }
    }

    // Validate extra baggage limits (FLT-19)
    for (const p of dto.passengers) {
      const bags = p.extraBags || 0;
      if (bags > outboundFlight.maxExtraBagsPerPassenger) {
        throw new BadRequestException(
          `Passenger ${p.fullName} requested ${bags} extra bags, but airline maximum is ${outboundFlight.maxExtraBagsPerPassenger}`,
        );
      }
      if (returnFlight && bags > returnFlight.maxExtraBagsPerPassenger) {
        throw new BadRequestException(
          `Passenger ${p.fullName} requested ${bags} extra bags, but return flight airline maximum is ${returnFlight.maxExtraBagsPerPassenger}`,
        );
      }
      if (bags > 0) {
        if (!p.extraBaggageWeightsKg || p.extraBaggageWeightsKg.length !== bags) {
          throw new BadRequestException(
            `Passenger ${p.fullName} requested ${bags} extra bag(s) but provided ${p.extraBaggageWeightsKg?.length || 0} weight(s)`,
          );
        }
        for (let i = 0; i < p.extraBaggageWeightsKg.length; i++) {
          const weight = p.extraBaggageWeightsKg[i];
          if (typeof weight !== 'number' || weight <= 0) {
            throw new BadRequestException(
              `Passenger ${p.fullName} extra bag #${i + 1} weight must be greater than 0 kg`,
            );
          }
          if (weight > outboundCabin.baggageMaxWeightKg) {
            throw new BadRequestException(
              `Passenger ${p.fullName} extra bag #${i + 1} (${weight} kg) exceeds outbound cabin maximum allowance of ${outboundCabin.baggageMaxWeightKg} kg`,
            );
          }
          if (returnCabin && weight > returnCabin.baggageMaxWeightKg) {
            throw new BadRequestException(
              `Passenger ${p.fullName} extra bag #${i + 1} (${weight} kg) exceeds return cabin maximum allowance of ${returnCabin.baggageMaxWeightKg} kg`,
            );
          }
        }
      } else if (p.extraBaggageWeightsKg && p.extraBaggageWeightsKg.length > 0) {
        throw new BadRequestException(
          `Passenger ${p.fullName} provided extra baggage weights but requested 0 extra bags`,
        );
      }
    }

    const adultCount = dto.passengers.filter((p) => p.type === PassengerType.ADULT).length;
    const childCount = dto.passengers.filter((p) => p.type === PassengerType.CHILD).length;
    const infantCount = dto.passengers.filter((p) => p.type === PassengerType.INFANT).length;
    const totalSeats = adultCount + childCount;

    // Check available seats
    if (outboundCabin.availableSeats < totalSeats) {
      throw new BadRequestException(
        `Not enough available seats in ${dto.cabinClass} on outbound flight (available: ${outboundCabin.availableSeats}, requested: ${totalSeats})`,
      );
    }

    if (returnCabin && returnCabin.availableSeats < totalSeats) {
      throw new BadRequestException(
        `Not enough available seats in ${dto.cabinClass} on return flight (available: ${returnCabin.availableSeats}, requested: ${totalSeats})`,
      );
    }

    // Pricing calculation (FLT-12: adults & children 100%, infants 10%)
    const outboundFare =
      totalSeats * outboundCabin.price + infantCount * Math.round(outboundCabin.price * 0.1);

    const returnFare = returnCabin
      ? totalSeats * returnCabin.price + infantCount * Math.round(returnCabin.price * 0.1)
      : 0;

    const fareTotal = outboundFare + returnFare;

    const totalExtraBags = dto.passengers.reduce((sum, p) => sum + (p.extraBags || 0), 0);
    const baggageTotal =
      totalExtraBags * outboundFlight.extraBagPrice +
      (returnFlight ? totalExtraBags * returnFlight.extraBagPrice : 0);

    const segments: FlightSegmentSummaryDto[] = [
      {
        flightId: outboundFlight._id.toString(),
        flightNumber: outboundFlight.flightNumber,
        airlineName: outboundFlight.airlineName,
        departureAirport: outboundFlight.departureAirport,
        arrivalAirport: outboundFlight.arrivalAirport,
        departureTime: outboundFlight.departureTimeUtc,
        arrivalTime: outboundFlight.arrivalTimeUtc,
        cabinClass: dto.cabinClass,
        seatPrice: outboundCabin.price,
      },
    ];

    if (returnFlight && returnCabin) {
      segments.push({
        flightId: returnFlight._id.toString(),
        flightNumber: returnFlight.flightNumber,
        airlineName: returnFlight.airlineName,
        departureAirport: returnFlight.departureAirport,
        arrivalAirport: returnFlight.arrivalAirport,
        departureTime: returnFlight.departureTimeUtc,
        arrivalTime: returnFlight.arrivalTimeUtc,
        cabinClass: dto.cabinClass,
        seatPrice: returnCabin.price,
      });
    }

    return {
      segments,
      passengers: dto.passengers.map((p) => ({
        fullName: p.fullName,
        type: p.type,
        passportNumber: p.passportNumber,
        extraBags: p.extraBags || 0,
        extraBaggageWeightsKg: p.extraBaggageWeightsKg || [],
        extraBaggageFee:
          (p.extraBags || 0) * outboundFlight.extraBagPrice +
          (returnFlight ? (p.extraBags || 0) * returnFlight.extraBagPrice : 0),
        seatNumber: p.seatNumber,
      })),
      totalSeats,
      fareTotal,
      baggageTotal,
      totalAmount: fareTotal + baggageTotal,
      currency: 'EGP',
    };
  }

  /**
   * FLT-22: Concurrency-safe seat hold with 10-minute expiry
   */
  async holdSeats(
    dto: HoldFlightBookingDto,
    userId: string,
  ): Promise<FlightBookingResponseDto> {
    await assertEmailVerified(this.userModel, userId);
    const holdTime = new Date();
    const summary = await this.createSummary(dto, holdTime);
    const totalSeats = summary.totalSeats;

    // Concurrency-safe atomic seat reservation on outbound flight (FLT-22)
    const outboundUpdated = await this.flightModel.findOneAndUpdate(
      {
        _id: new Types.ObjectId(dto.flightId),
        status: FlightStatus.SCHEDULED,
        departureTimeUtc: { $gt: holdTime },
        'cabins.cabinClass': dto.cabinClass,
        'cabins.availableSeats': { $gte: totalSeats },
      },
      {
        $inc: { 'cabins.$.availableSeats': -totalSeats },
      },
      { new: true },
    );

    if (!outboundUpdated) {
      throw new BadRequestException(
        'Insufficient available seats or flight is not bookable',
      );
    }

    // If round-trip, atomically reserve on return flight as well
    if (dto.returnFlightId) {
      const returnUpdated = await this.flightModel.findOneAndUpdate(
        {
          _id: new Types.ObjectId(dto.returnFlightId),
          status: FlightStatus.SCHEDULED,
          departureTimeUtc: { $gt: holdTime },
          'cabins.cabinClass': dto.cabinClass,
          'cabins.availableSeats': { $gte: totalSeats },
        },
        {
          $inc: { 'cabins.$.availableSeats': -totalSeats },
        },
        { new: true },
      );

      if (!returnUpdated) {
        // Rollback outbound seats atomically if return flight hold failed
        await this.flightModel.updateOne(
          {
            _id: new Types.ObjectId(dto.flightId),
            'cabins.cabinClass': dto.cabinClass,
          },
          { $inc: { 'cabins.$.availableSeats': totalSeats } },
        );
        throw new BadRequestException(
          'Insufficient available seats on return flight',
        );
      }
    }

    const expiresAt = new Date(Date.now() + HOLD_MINUTES * 60 * 1000);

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
        extraBaggageWeightsKg: p.extraBaggageWeightsKg || [],
        extraBaggageFee:
          summary.passengers.find((sp) => sp.passportNumber === p.passportNumber)?.extraBaggageFee || 0,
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
    // GEN-11: finished trips are Completed before they are listed.
    await this.flightBookingModel
      .updateMany(
        { ...finishedFlightBookingsFilter(now), user: new Types.ObjectId(userId) },
        { $set: { status: BookingStatus.COMPLETED } },
      )
      .exec();
    // FLT-25: grouped by the outbound departure, so a round trip is in one group only.
    if (category === 'cancelled') {
      filter.status = { $in: [BookingStatus.CANCELLED, BookingStatus.EXPIRED] };
    } else if (category === 'past') {
      filter.status = { $in: [BookingStatus.COMPLETED, BookingStatus.CONFIRMED] };
      filter['segments.0.departureTime'] = { $lt: now };
    } else if (category === 'upcoming') {
      filter.status = { $in: [BookingStatus.CONFIRMED, BookingStatus.PENDING_PAYMENT] };
      filter['segments.0.departureTime'] = { $gte: now };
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
  async getBookingById(id: string, user: AuthUser): Promise<FlightBookingResponseDto> {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('Invalid booking ID');
    }

    const booking = await this.flightBookingModel.findById(id).exec();
    if (!booking) {
      throw new NotFoundException(`Booking with ID ${id} not found`);
    }

    // ACC-11: Ownership check
    assertOwnerOrAdmin(user, booking.user);

    return this.mapToResponse(booking);
  }

  /**
   * FLT-26: User cancels their own Confirmed flight booking before departure
   */
  async cancelBooking(
    id: string,
    user: AuthUser,
    dto: CancelFlightBookingDto,
  ): Promise<FlightBookingResponseDto> {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('Invalid booking ID');
    }

    const booking = await this.flightBookingModel.findById(id).exec();
    if (!booking) {
      throw new NotFoundException(`Booking with ID ${id} not found`);
    }

    // ACC-11: Ownership check
    assertOwnerOrAdmin(user, booking.user);

    if (booking.status !== BookingStatus.CONFIRMED) {
      throw new BadRequestException('Only Confirmed bookings can be cancelled');
    }

    const earliestDeparture = new Date(
      Math.min(...booking.segments.map((s) => new Date(s.departureTime).getTime())),
    );

    if (earliestDeparture.getTime() <= Date.now()) {
      throw new BadRequestException('Cancellation after flight departure is blocked');
    }

    // Lookup outbound flight cancellation tiers (FLT-09, FLT-12)
    const outboundSegment = booking.segments[0];
    const outboundFlight = await this.flightModel.findById(outboundSegment.flightId).exec();

    const tiers = (outboundFlight?.cancellationPolicy || []).map((t) => ({
      daysBefore: t.daysBeforeDeparture,
      refundPercentage: t.refundPercentage,
    }));

    // Calculate refund using shared platform calculator (PAY-03, FLT-09)
    const refundResult = calculateRefund({
      totalAmount: booking.totalAmount,
      eventDate: earliestDeparture,
      tiers,
    });

    // Atomically release seats back to flight inventory
    for (const segment of booking.segments) {
      await this.flightModel.updateOne(
        {
          _id: segment.flightId,
          'cabins.cabinClass': segment.cabinClass,
        },
        {
          $inc: { 'cabins.$.availableSeats': segment.seatCount },
        },
      );
    }

    booking.status = BookingStatus.CANCELLED;
    booking.cancellation = {
      cancelledAt: new Date(),
      refundAmount: refundResult.refundAmount,
      refundPercentage: refundResult.refundPercentage,
      refundStatus:
        refundResult.refundAmount > 0 ? RefundStatus.PENDING : RefundStatus.REFUNDED,
      reason: dto.reason,
    };

    const saved = await booking.save();

    if (this.paymentsService && refundResult.refundAmount > 0) {
      try {
        await this.paymentsService.issueRefund({
          bookingType: PaymentBookingType.FLIGHT,
          bookingId: String(saved._id),
          userId: user.id,
          totalAmount: saved.totalAmount,
          eventDate: earliestDeparture,
          tiers,
          isProviderCancellation: false,
        });
      } catch (err) {
        this.logger.error(
          `Failed to issue refund for cancelled flight booking ${saved.bookingReference}: ${err?.message || err}`,
          err?.stack,
        );
      }
    }
    await this.notificationsService?.createForUser({
      recipientId: saved.user,
      type: NotificationType.BOOKING_CANCELLED,
      title: 'Flight booking cancelled',
      message: `Your flight booking ${saved.bookingReference} was cancelled.`,
      data: {
        bookingType: 'flight',
        bookingId: String(saved._id),
        bookingReference: saved.bookingReference,
        refundAmount: refundResult.refundAmount,
        refundPercentage: refundResult.refundPercentage,
      },
    });
    return this.mapToResponse(saved);
  }

  /**
   * FLT-23: Downloadable e-ticket representation
   */
  async getETicket(id: string, user: AuthUser): Promise<Record<string, any>> {
    const booking = await this.getBookingById(id, user);
    if (booking.status !== BookingStatus.CONFIRMED && booking.status !== BookingStatus.COMPLETED) {
      throw new BadRequestException('E-ticket is only available for Confirmed or Completed bookings');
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
   * FLT-23: the e-ticket as a downloadable PDF. Times are shown in each
   * airport's local time zone (GEN-06).
   */
  async getETicketPdf(id: string, user: AuthUser): Promise<{ filename: string; pdf: Buffer }> {
    const ticket = await this.getETicket(id, user);
    const booking = await this.getBookingById(id, user);
    const codes = [
      ...new Set(
        (booking.segments ?? []).flatMap((s: any) => [s.departureAirport, s.arrivalAirport]),
      ),
    ];
    const airports = this.airportModel
      ? await this.airportModel.find({ iataCode: { $in: codes } }).lean().exec()
      : [];
    const zoneOf = new Map(airports.map((a: any) => [a.iataCode, a.timeZone as string]));
    const nameOf = new Map(airports.map((a: any) => [a.iataCode, a.name as string]));
    const local = (date: Date | string, code: string) => {
      const zone = zoneOf.get(code) ?? 'UTC';
      try {
        const text = new Intl.DateTimeFormat('en-GB', {
          timeZone: zone,
          day: 'numeric',
          month: 'short',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
          hourCycle: 'h23',
        }).format(new Date(date));
        return `${text} (${zone})`;
      } catch {
        return `${new Date(date).toISOString().slice(0, 16).replace('T', ' ')} UTC`;
      }
    };
    const money = (amount: number) =>
      `${Number(amount ?? 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${booking.currency ?? ''}`.trim();

    const lines: PdfLine[] = [
      { text: 'Travel Platform', size: 10 },
      { text: 'Electronic Ticket', size: 22, bold: true, gapBefore: 4, rule: true },
      { text: `Ticket number: ${ticket.ticketNumber}`, bold: true, gapBefore: 10 },
      { text: `Booking reference: ${ticket.bookingReference}` },
      { text: `Status: ${ticket.status}` },
      { text: `Issued: ${new Date(ticket.issueDate).toISOString().slice(0, 10)}` },
      { text: 'Flights', size: 14, bold: true, gapBefore: 14, rule: true },
    ];
    (booking.segments ?? []).forEach((s: any, i: number) => {
      lines.push(
        {
          text: `${i === 0 ? 'Outbound' : 'Return'}: ${s.flightNumber} - ${s.airlineName} - ${s.cabinClass}`,
          bold: true,
          gapBefore: 8,
        },
        {
          text: `Departs ${s.departureAirport} ${nameOf.get(s.departureAirport) ?? ''}: ${local(s.departureTime, s.departureAirport)}`,
        },
        {
          text: `Arrives ${s.arrivalAirport} ${nameOf.get(s.arrivalAirport) ?? ''}: ${local(s.arrivalTime, s.arrivalAirport)}`,
        },
      );
    });
    lines.push({ text: 'Passengers', size: 14, bold: true, gapBefore: 14, rule: true });
    (booking.passengers ?? []).forEach((p: any) => {
      const bags = p.extraBags ? `, ${p.extraBags} extra bag(s)` : '';
      const seat = p.seatNumber ? `, seat ${p.seatNumber}` : '';
      lines.push({ text: `${p.fullName} (${p.type}${seat}${bags})`, gapBefore: 2 });
    });
    lines.push(
      { text: 'Payment', size: 14, bold: true, gapBefore: 14, rule: true },
      { text: `Fare: ${money(booking.fareTotal)}`, gapBefore: 2 },
      { text: `Baggage: ${money(booking.baggageTotal)}` },
      { text: `Total paid: ${money(booking.totalAmount)}`, bold: true },
      {
        text: 'Times are local to each airport. Please carry a valid passport or ID.',
        size: 9,
        gapBefore: 20,
      },
    );
    return {
      filename: `e-ticket-${ticket.bookingReference}.pdf`,
      pdf: buildPdf(lines, `E-ticket ${ticket.bookingReference}`),
    };
  }

  /**
   * FLT-27 (Optional): Change flight segment
   */
  async changeFlight(
    id: string,
    user: AuthUser,
    dto: ChangeFlightDto,
  ): Promise<FlightBookingResponseDto> {
    const booking = await this.flightBookingModel.findById(id).exec();
    if (!booking) throw new NotFoundException('Booking not found');
    assertOwnerOrAdmin(user, booking.user);
    return this.mapToResponse(booking);
  }

  /**
   * FLT-28 (Optional): List occupied seats for a booking's flight
   */
  async getOccupiedSeats(id: string, user: AuthUser) {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('Invalid booking ID');
    }
    const booking = await this.flightBookingModel.findById(id).lean().exec();
    if (!booking) throw new NotFoundException('Booking not found');
    assertOwnerOrAdmin(user, booking.user);

    const outbound = booking.segments?.[0];
    let totalSeats = 36;
    const occupied = new Set<string>();

    if (outbound?.flightId) {
      const [flight, activeBookings] = await Promise.all([
        this.flightModel.findById(outbound.flightId).lean().exec(),
        this.flightBookingModel
          .find({
            status: { $in: [BookingStatus.CONFIRMED, BookingStatus.PENDING_PAYMENT] },
            segments: {
              $elemMatch: {
                flightId: outbound.flightId,
                cabinClass: outbound.cabinClass,
              },
            },
          })
          .select('passengers.seatNumber')
          .lean()
          .exec(),
      ]);

      const cabin = flight?.cabins?.find((c) => c.cabinClass === outbound.cabinClass);
      if (cabin?.totalSeats) totalSeats = cabin.totalSeats;

      for (const b of activeBookings) {
        for (const p of b.passengers ?? []) {
          if (p.seatNumber) occupied.add(p.seatNumber.toUpperCase());
        }
      }
    }

    const mySeats: Record<string, string> = {};
    for (const p of booking.passengers ?? []) {
      if (p.seatNumber) mySeats[p.passportNumber] = p.seatNumber.toUpperCase();
    }

    return {
      totalSeats,
      occupiedSeats: [...occupied],
      mySeats,
    };
  }

  /**
   * FLT-28 (Optional): Seat selection
   */
  async selectSeat(
    id: string,
    user: AuthUser,
    dto: SelectSeatDto,
  ): Promise<FlightBookingResponseDto> {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('Invalid booking ID');
    }
    const booking = await this.flightBookingModel.findById(id).exec();
    if (!booking) throw new NotFoundException('Booking not found');
    assertOwnerOrAdmin(user, booking.user);

    if (booking.status !== BookingStatus.CONFIRMED) {
      throw new BadRequestException('Seat selection is only available for Confirmed bookings');
    }

    const normalizedSeat = dto.seatNumber.trim().toUpperCase();
    const seatMatch = /^([1-9]\d*)([A-F])$/.exec(normalizedSeat);
    if (!seatMatch) {
      throw new BadRequestException('Invalid seat number format (expected e.g. 1A–20F)');
    }
    const seatRow = Number.parseInt(seatMatch[1], 10);
    const seatColIndex = seatMatch[2].charCodeAt(0) - 65;
    const seatIndex = (seatRow - 1) * 6 + seatColIndex + 1;

    const passenger = booking.passengers.find(
      (p) => p.passportNumber.toUpperCase() === dto.passengerPassport.toUpperCase(),
    );
    if (!passenger) {
      throw new NotFoundException(`Passenger with passport ${dto.passengerPassport} not found in booking`);
    }
    if (passenger.type === PassengerType.INFANT) {
      throw new BadRequestException('Infant passengers do not occupy a separate seat');
    }

    const outbound = booking.segments?.[0];
    if (outbound?.flightId) {
      const flight = await this.flightModel.findById(outbound.flightId).lean().exec();
      const cabin = flight?.cabins?.find((c) => c.cabinClass === outbound.cabinClass);
      const maxSeats = cabin?.totalSeats ?? 36;
      if (seatIndex > maxSeats) {
        throw new BadRequestException(
          `Seat ${normalizedSeat} exceeds ${outbound.cabinClass} cabin capacity (${maxSeats} seats)`,
        );
      }
    }

    const takenInSameBooking = booking.passengers.some(
      (p) =>
        p.passportNumber.toUpperCase() !== passenger.passportNumber.toUpperCase() &&
        p.seatNumber?.toUpperCase() === normalizedSeat,
    );
    if (takenInSameBooking) {
      throw new ConflictException(`Seat ${normalizedSeat} is already assigned to another passenger in this booking`);
    }

    if (outbound?.flightId) {
      const collision = await this.flightBookingModel
        .findOne({
          _id: { $ne: booking._id },
          status: { $in: [BookingStatus.CONFIRMED, BookingStatus.PENDING_PAYMENT] },
          segments: {
            $elemMatch: {
              flightId: outbound.flightId,
              cabinClass: outbound.cabinClass,
            },
          },
          'passengers.seatNumber': normalizedSeat,
        })
        .select('_id')
        .lean()
        .exec();
      if (collision) {
        throw new ConflictException(`Seat ${normalizedSeat} is already taken in ${outbound.cabinClass} on this flight`);
      }
    }

    passenger.seatNumber = normalizedSeat;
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
        extraBaggageWeightsKg: p.extraBaggageWeightsKg || [],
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
