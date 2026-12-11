import {
  BadRequestException,
  ConflictException,
  forwardRef,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Airline, AirlineDocument } from '../airlines/schemas/airline.schema';
import type { AuthUser } from '../auth/auth-user.interface';
import { assertOwnerOrAdmin } from '../auth/ownership';
import { BookingStatus, FlightStatus } from '../common/enums';
import { Flight, FlightDocument } from '../flights/schemas/flight.schema';
import { NotificationsService } from '../notifications/notifications.service';
import { NotificationType } from '../notifications/schemas/notification.schema';
import { PaymentsService } from '../payments/payments.service';
import { StripeService } from '../payments/stripe.service';
import { formatMoneyLabel } from '../payments/utils/format-money';
import { FlightBookingResponseDto } from './dto/booking-response.dto';
import { ChangeFlightDto } from './dto/optional-booking.dto';
import { PassengerType } from './enums/passenger-type.enum';
import { RefundStatus } from './enums/refund-status.enum';
import {
  FlightBooking,
  FlightBookingDocument,
} from './schemas/flight-booking.schema';

export interface FlightChangeOptionDto {
  flightId: string;
  flightNumber: string;
  airlineName: string;
  departureAirport: string;
  arrivalAirport: string;
  departureTime: Date;
  arrivalTime: Date;
  cabinClass: string;
  seatPrice: number;
  availableSeats: number;
  oldSegmentFare: number;
  newSegmentFare: number;
  fareDifference: number;
  currency: string;
}

export interface FlightChangeResultDto {
  paymentRequired: boolean;
  fareDifference: number;
  currency: string;
  paymentIntentId?: string;
  clientSecret?: string | null;
  refundAmount?: number;
  refundId?: string;
  refundStatus?: RefundStatus;
  booking?: FlightBookingResponseDto;
}

@Injectable()
export class FlightChangeService {
  private readonly logger = new Logger(FlightChangeService.name);

  constructor(
    @InjectModel(FlightBooking.name)
    private readonly flightBookingModel: Model<FlightBookingDocument>,
    @InjectModel(Flight.name)
    private readonly flightModel: Model<FlightDocument>,
    @Optional()
    @InjectModel(Airline.name)
    private readonly airlineModel?: Model<AirlineDocument>,
    @Optional()
    @Inject(forwardRef(() => StripeService))
    private readonly stripeService?: StripeService,
    @Optional()
    private readonly notificationsService?: NotificationsService,
    @Optional()
    @Inject(forwardRef(() => PaymentsService))
    private readonly paymentsService?: PaymentsService,
  ) {}

  /** Refunds a fare-difference payment that could not be used. */
  private async refundUnusedChangePayment(
    paymentIntentId: string,
    amount: number,
    bookingReference: string,
  ): Promise<boolean> {
    if (!this.stripeService) return false;
    try {
      await this.stripeService.createRefund({
        paymentIntentId,
        amountMajorUnits: amount,
      });
      return true;
    } catch (error) {
      this.logger.error(
        `Failed to refund unused fare-difference payment ${paymentIntentId} for booking ${bookingReference}`,
        error instanceof Error ? error.stack : undefined,
      );
      return false;
    }
  }

  private computeSegmentFare(
    seatPrice: number,
    totalSeats: number,
    infantCount: number,
  ): number {
    return totalSeats * seatPrice + infantCount * Math.round(seatPrice * 0.1);
  }

  private countInfants(booking: FlightBookingDocument): number {
    return (booking.passengers ?? []).filter(
      (p) => p.type === PassengerType.INFANT,
    ).length;
  }

  private async isAirlineActive(airlineId: Types.ObjectId): Promise<boolean> {
    if (!this.airlineModel) return true;
    const airline = await this.airlineModel
      .findById(airlineId)
      .select('isActive')
      .lean()
      .exec();
    return !airline || airline.isActive !== false;
  }

  private validateSegmentForChange(
    booking: FlightBookingDocument,
    segmentIndex: number,
    now: Date,
  ) {
    if (booking.status !== BookingStatus.CONFIRMED) {
      throw new BadRequestException(
        'Only Confirmed bookings can be changed to a different flight',
      );
    }

    if (
      !Number.isInteger(segmentIndex) ||
      segmentIndex < 0 ||
      segmentIndex >= booking.segments.length
    ) {
      throw new BadRequestException('Invalid flight segment index');
    }

    const segment = booking.segments[segmentIndex];
    if (new Date(segment.departureTime) <= now) {
      throw new BadRequestException(
        'Cannot change a flight that has already departed',
      );
    }
    return segment;
  }

  private assertRoundTripChronology(
    booking: FlightBookingDocument,
    segmentIndex: number,
    newDeparture: Date,
    newArrival: Date,
  ): void {
    if (!booking.isRoundTrip || booking.segments.length < 2) return;

    if (segmentIndex === 0) {
      const returnSegment = booking.segments[1];
      if (newArrival >= new Date(returnSegment.departureTime)) {
        throw new BadRequestException(
          'New outbound flight must arrive before the return flight departs',
        );
      }
    } else if (segmentIndex === 1) {
      const outboundSegment = booking.segments[0];
      if (newDeparture <= new Date(outboundSegment.arrivalTime)) {
        throw new BadRequestException(
          'New return flight must depart after the outbound flight arrives',
        );
      }
    }
  }

  async getChangeOptions(
    bookingId: string,
    user: AuthUser,
    query: { date?: string; segmentIndex?: number } = {},
  ) {
    if (!Types.ObjectId.isValid(bookingId)) {
      throw new BadRequestException('Invalid booking ID');
    }

    const booking = await this.flightBookingModel.findById(bookingId).exec();
    if (!booking) throw new NotFoundException('Booking not found');
    assertOwnerOrAdmin(user, booking.user);

    const now = new Date();
    const segmentIndex = query.segmentIndex ?? 0;
    const segment = this.validateSegmentForChange(booking, segmentIndex, now);

    const filter: Record<string, any> = {
      _id: { $ne: segment.flightId },
      status: FlightStatus.SCHEDULED,
      departureAirport: segment.departureAirport,
      arrivalAirport: segment.arrivalAirport,
      departureTimeUtc: { $gt: now },
      cabins: {
        $elemMatch: {
          cabinClass: segment.cabinClass,
          availableSeats: { $gte: booking.totalSeats },
        },
      },
    };

    if (query.date?.trim()) {
      const trimmedDate = query.date.trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmedDate)) {
        throw new BadRequestException('date must be in YYYY-MM-DD format');
      }
      const start = new Date(`${trimmedDate}T00:00:00.000Z`);
      const end = new Date(`${trimmedDate}T23:59:59.999Z`);
      filter.departureTimeUtc = {
        $gte: start > now ? start : now,
        $lte: end,
      };
    }

    const candidates = await this.flightModel
      .find(filter)
      .sort({ departureTimeUtc: 1 })
      .limit(25)
      .lean()
      .exec();

    const infantCount = this.countInfants(booking);
    const oldSegmentFare = this.computeSegmentFare(
      segment.seatPrice,
      booking.totalSeats,
      infantCount,
    );

    const options: FlightChangeOptionDto[] = [];
    for (const flight of candidates) {
      if (booking.isRoundTrip && booking.segments.length >= 2) {
        if (
          segmentIndex === 0 &&
          new Date(flight.arrivalTimeUtc) >= new Date(booking.segments[1].departureTime)
        ) {
          continue;
        }
        if (
          segmentIndex === 1 &&
          new Date(flight.departureTimeUtc) <= new Date(booking.segments[0].arrivalTime)
        ) {
          continue;
        }
      }

      if (!(await this.isAirlineActive(flight.airlineId))) continue;

      const cabin = flight.cabins.find(
        (c) => c.cabinClass === segment.cabinClass && c.availableSeats >= booking.totalSeats,
      );
      if (!cabin) continue;

      const newSegmentFare = this.computeSegmentFare(
        cabin.price,
        booking.totalSeats,
        infantCount,
      );
      const fareDifference =
        Math.round((newSegmentFare - oldSegmentFare) * 100) / 100;

      options.push({
        flightId: String(flight._id),
        flightNumber: flight.flightNumber,
        airlineName: flight.airlineName,
        departureAirport: flight.departureAirport,
        arrivalAirport: flight.arrivalAirport,
        departureTime: flight.departureTimeUtc,
        arrivalTime: flight.arrivalTimeUtc,
        cabinClass: cabin.cabinClass,
        seatPrice: cabin.price,
        availableSeats: cabin.availableSeats,
        oldSegmentFare,
        newSegmentFare,
        fareDifference,
        currency: booking.currency,
      });
    }

    return {
      bookingId: booking._id.toString(),
      bookingReference: booking.bookingReference,
      segmentIndex,
      currentSegment: {
        flightId: segment.flightId.toString(),
        flightNumber: segment.flightNumber,
        airlineName: segment.airlineName,
        departureAirport: segment.departureAirport,
        arrivalAirport: segment.arrivalAirport,
        departureTime: segment.departureTime,
        arrivalTime: segment.arrivalTime,
        cabinClass: segment.cabinClass,
        seatPrice: segment.seatPrice,
      },
      currency: booking.currency,
      options,
    };
  }

  async changeFlight(
    bookingId: string,
    user: AuthUser,
    dto: ChangeFlightDto,
  ): Promise<FlightChangeResultDto> {
    if (!Types.ObjectId.isValid(bookingId)) {
      throw new BadRequestException('Invalid booking ID');
    }
    if (!Types.ObjectId.isValid(dto.newFlightId)) {
      throw new BadRequestException('Invalid new flight ID');
    }

    const booking = await this.flightBookingModel.findById(bookingId).exec();
    if (!booking) throw new NotFoundException('Booking not found');
    assertOwnerOrAdmin(user, booking.user);

    const now = new Date();
    const segmentIndex = dto.segmentIndex ?? 0;
    const oldSegment = this.validateSegmentForChange(booking, segmentIndex, now);

    if (oldSegment.flightId.toString() === dto.newFlightId) {
      throw new BadRequestException('Please choose a different flight');
    }

    const newFlight = await this.flightModel.findById(dto.newFlightId).exec();
    if (
      !newFlight ||
      newFlight.status !== FlightStatus.SCHEDULED ||
      new Date(newFlight.departureTimeUtc) <= now
    ) {
      throw new BadRequestException(
        'Selected replacement flight is not available for booking',
      );
    }

    if (
      newFlight.departureAirport !== oldSegment.departureAirport ||
      newFlight.arrivalAirport !== oldSegment.arrivalAirport
    ) {
      throw new BadRequestException(
        'Replacement flight must operate on the same route (departure and arrival airports)',
      );
    }

    if (!(await this.isAirlineActive(newFlight.airlineId))) {
      throw new BadRequestException(
        'The selected airline is currently deactivated and cannot be booked',
      );
    }

    this.assertRoundTripChronology(
      booking,
      segmentIndex,
      new Date(newFlight.departureTimeUtc),
      new Date(newFlight.arrivalTimeUtc),
    );

    const targetCabinClass = dto.cabinClass ?? oldSegment.cabinClass;
    const targetCabin = newFlight.cabins.find(
      (c) => c.cabinClass === targetCabinClass,
    );
    if (!targetCabin) {
      throw new BadRequestException(
        `Cabin class '${targetCabinClass}' is not available on flight ${newFlight.flightNumber}`,
      );
    }
    if (targetCabin.availableSeats < booking.totalSeats) {
      throw new ConflictException(
        `Not enough seats in ${targetCabinClass} on flight ${newFlight.flightNumber}`,
      );
    }

    const infantCount = this.countInfants(booking);
    const oldSegmentFare = this.computeSegmentFare(
      oldSegment.seatPrice,
      booking.totalSeats,
      infantCount,
    );
    const newSegmentFare = this.computeSegmentFare(
      targetCabin.price,
      booking.totalSeats,
      infantCount,
    );
    const fareDifference =
      Math.round((newSegmentFare - oldSegmentFare) * 100) / 100;

    // Step 1 of positive fare difference: create a Stripe PaymentIntent and ask client to pay
    if (fareDifference > 0 && !dto.paymentIntentId) {
      if (!this.stripeService) {
        throw new ServiceUnavailableException(
          'Stripe payment service is unavailable for flight change fare differences',
        );
      }
      const pi = await this.stripeService.createPaymentIntent({
        amountMajorUnits: fareDifference,
        currency: booking.currency,
        metadata: {
          type: 'flight_change',
          bookingId: booking._id.toString(),
          newFlightId: newFlight._id.toString(),
          segmentIndex: String(segmentIndex),
          userId: user.id,
        },
      });
      return {
        paymentRequired: true,
        fareDifference,
        currency: booking.currency,
        paymentIntentId: pi.id,
        clientSecret: pi.client_secret,
      };
    }

    // Step 2 of positive fare difference: verify the PaymentIntent succeeded before swapping seats
    if (fareDifference > 0 && dto.paymentIntentId) {
      if (!this.stripeService) {
        throw new ServiceUnavailableException(
          'Stripe payment service is unavailable to verify fare difference payment',
        );
      }
      const pi = await this.stripeService.retrievePaymentIntent(
        dto.paymentIntentId.trim(),
      );
      const expectedMinorUnits = Math.round(fareDifference * 100);
      if (
        pi.status !== 'succeeded' ||
        pi.metadata?.type !== 'flight_change' ||
        pi.metadata?.bookingId !== booking._id.toString() ||
        pi.metadata?.newFlightId !== newFlight._id.toString() ||
        pi.amount < expectedMinorUnits
      ) {
        throw new BadRequestException(
          'Fare difference payment has not succeeded or does not match this flight change',
        );
      }
      if (
        this.paymentsService &&
        (await this.paymentsService.isPaymentIntentRecorded(pi.id))
      ) {
        throw new BadRequestException(
          'This fare difference payment has already been used',
        );
      }
    }

    // Atomically reserve seats on the new flight before releasing the old flight's seats
    const reservedNewFlight = await this.flightModel
      .findOneAndUpdate(
        {
          _id: newFlight._id,
          status: FlightStatus.SCHEDULED,
          cabins: {
            $elemMatch: {
              cabinClass: targetCabinClass,
              availableSeats: { $gte: booking.totalSeats },
            },
          },
        },
        { $inc: { 'cabins.$.availableSeats': -booking.totalSeats } },
        { new: true },
      )
      .exec();

    if (!reservedNewFlight) {
      if (fareDifference > 0 && dto.paymentIntentId) {
        const refunded = await this.refundUnusedChangePayment(
          dto.paymentIntentId.trim(),
          fareDifference,
          booking.bookingReference,
        );
        throw new ConflictException(
          refunded
            ? 'Selected flight no longer has enough available seats. Your fare difference payment has been refunded.'
            : 'Selected flight no longer has enough available seats. Your fare difference payment could not be refunded automatically; please contact support.',
        );
      }
      throw new ConflictException(
        'Selected flight no longer has enough available seats. Please choose another flight.',
      );
    }

    // Release seats on the previous flight
    await this.flightModel
      .updateOne(
        {
          _id: oldSegment.flightId,
          'cabins.cabinClass': oldSegment.cabinClass,
        },
        { $inc: { 'cabins.$.availableSeats': booking.totalSeats } },
      )
      .exec();

    // Update segment, clear stale seat numbers, and adjust booking totals
    booking.segments[segmentIndex] = {
      flightId: newFlight._id as Types.ObjectId,
      airlineId: newFlight.airlineId,
      flightNumber: newFlight.flightNumber,
      airlineName: newFlight.airlineName,
      departureAirport: newFlight.departureAirport,
      arrivalAirport: newFlight.arrivalAirport,
      departureTime: newFlight.departureTimeUtc,
      arrivalTime: newFlight.arrivalTimeUtc,
      cabinClass: targetCabinClass,
      seatPrice: targetCabin.price,
      seatCount: booking.totalSeats,
    };

    if (segmentIndex === 0) {
      for (const p of booking.passengers) {
        p.seatNumber = undefined;
      }
    }

    booking.fareTotal = Math.max(
      0,
      Math.round((booking.fareTotal + fareDifference) * 100) / 100,
    );
    booking.totalAmount = Math.max(
      0,
      Math.round((booking.totalAmount + fareDifference) * 100) / 100,
    );

    const saved = await booking.save();

    // Higher fare: store the fare-difference payment so later refunds use it (PAY-03)
    if (fareDifference > 0 && dto.paymentIntentId && this.paymentsService) {
      try {
        await this.paymentsService.recordFlightChangePayment({
          bookingId: booking._id.toString(),
          userId: booking.user.toString(),
          paymentIntentId: dto.paymentIntentId.trim(),
          amount: fareDifference,
          currency: booking.currency,
        });
      } catch (error) {
        this.logger.error(
          `Failed to record fare-difference payment for booking ${booking.bookingReference}`,
          error instanceof Error ? error.stack : undefined,
        );
      }
    }

    // If new flight is cheaper, issue a Stripe partial refund on the original payment
    let refundAmount = 0;
    let refundId: string | undefined;
    let refundStatus: RefundStatus | undefined;

    if (fareDifference < 0) {
      refundAmount = Math.abs(fareDifference);
      if (this.paymentsService) {
        // Recorded refund + notification through PaymentsService (PAY-03)
        try {
          const result = await this.paymentsService.issueFlightChangeRefund({
            bookingId: booking._id.toString(),
            userId: booking.user.toString(),
            amount: refundAmount,
            bookingReference: booking.bookingReference,
          });
          refundId = result.refunds[0]?._id.toString();
          refundStatus = result.status as unknown as RefundStatus;
        } catch (error) {
          this.logger.error(
            `Failed to issue fare-difference refund for booking ${booking.bookingReference}`,
            error instanceof Error ? error.stack : undefined,
          );
          refundStatus = RefundStatus.FAILED;
        }
      } else if (this.stripeService && booking.paymentId?.startsWith('pi_')) {
        try {
          const refund = await this.stripeService.createRefund({
            paymentIntentId: booking.paymentId,
            amountMajorUnits: refundAmount,
          });
          refundId = refund.id;
          refundStatus =
            refund.status === 'succeeded'
              ? RefundStatus.REFUNDED
              : refund.status === 'failed'
                ? RefundStatus.FAILED
                : RefundStatus.PENDING;
        } catch (error) {
          this.logger.error(
            `Failed to issue Stripe fare-difference refund for booking ${booking.bookingReference}`,
            error instanceof Error ? error.stack : undefined,
          );
          refundStatus = RefundStatus.FAILED;
        }
      } else {
        refundStatus = RefundStatus.PENDING;
      }
    }

    await this.notificationsService?.createForUser({
      recipientId: booking.user,
      type: NotificationType.BOOKING_CONFIRMED,
      title: 'Flight booking changed',
      message: `Booking ${booking.bookingReference} was changed from ${oldSegment.flightNumber} to ${newFlight.flightNumber}.${
        fareDifference > 0
          ? ` Fare difference paid: ${formatMoneyLabel(fareDifference, booking.currency)}.`
          : fareDifference < 0
            ? ` Refund initiated: ${formatMoneyLabel(Math.abs(fareDifference), booking.currency)}.`
            : ''
      }`,
      data: {
        bookingId: booking._id.toString(),
        bookingReference: booking.bookingReference,
        oldFlightNumber: oldSegment.flightNumber,
        newFlightNumber: newFlight.flightNumber,
        fareDifference,
      },
    });

    return {
      paymentRequired: false,
      fareDifference,
      currency: saved.currency,
      ...(refundAmount > 0 ? { refundAmount, refundId, refundStatus } : {}),
      booking: this.mapToResponse(saved),
    };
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
