import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { Connection, Model, Types } from 'mongoose';
import type { AuthUser } from '../auth/auth-user.interface';
import { assertModeratorOf } from '../auth/ownership';
import { BookingStatus, FlightStatus, ProviderType } from '../common/enums';
import { RefundStatus as BookingRefundStatus } from '../flight-bookings/enums/refund-status.enum';
import {
  FlightBooking,
  FlightBookingDocument,
} from '../flight-bookings/schemas/flight-booking.schema';
import { NotificationsService } from '../notifications/notifications.service';
import { NotificationType } from '../notifications/schemas/notification.schema';
import {
  PaymentBookingType,
  RefundStatus,
} from '../payments/enums/payment.enums';
import { PaymentsService } from '../payments/payments.service';
import { Flight, FlightDocument } from './schemas/flight.schema';

@Injectable()
export class FlightCancellationService {
  constructor(
    @InjectModel(Flight.name)
    private readonly flightModel: Model<FlightDocument>,
    @InjectModel(FlightBooking.name)
    private readonly bookingModel: Model<FlightBookingDocument>,
    @InjectConnection()
    private readonly connection: Connection,
    @Inject(forwardRef(() => PaymentsService))
    private readonly paymentsService: PaymentsService,
    private readonly notificationsService: NotificationsService,
  ) {}

  async cancelFlight(flightId: string, user: AuthUser) {
    if (!Types.ObjectId.isValid(flightId)) {
      throw new BadRequestException('Invalid flight ID');
    }

    const flight = await this.flightModel.findById(flightId).exec();
    if (!flight) throw new NotFoundException('Flight not found');
    assertModeratorOf(user, ProviderType.AIRLINE, flight.airlineId);

    if (flight.status === FlightStatus.CANCELLED) {
      return {
        flightId,
        status: FlightStatus.CANCELLED,
        alreadyCancelled: true,
        cancelledBookings: 0,
        failedRefunds: 0,
      };
    }
    if (flight.status !== FlightStatus.SCHEDULED) {
      throw new BadRequestException('Only Scheduled flights can be cancelled');
    }

    const session = await this.connection.startSession();
    const affected: Array<{
      booking: FlightBookingDocument;
      wasConfirmed: boolean;
    }> = [];
    try {
      await session.withTransaction(async () => {
        affected.length = 0;
        const cancelledFlight = await this.flightModel
          .findOneAndUpdate(
            { _id: flight._id, status: FlightStatus.SCHEDULED },
            { $set: { status: FlightStatus.CANCELLED } },
            { new: true, runValidators: true, session },
          )
          .exec();
        if (!cancelledFlight) {
          throw new ConflictException(
            'Flight status changed; reload and retry',
          );
        }

        const bookings = await this.bookingModel
          .find({
            'segments.flightId': flight._id,
            status: {
              $in: [BookingStatus.CONFIRMED, BookingStatus.PENDING_PAYMENT],
            },
          })
          .session(session)
          .exec();

        for (const booking of bookings) {
          const wasConfirmed = booking.status === BookingStatus.CONFIRMED;
          const saved = await this.bookingModel
            .findOneAndUpdate(
              { _id: booking._id, status: booking.status },
              {
                $set: {
                  status: BookingStatus.CANCELLED,
                  cancellation: {
                    cancelledAt: new Date(),
                    refundAmount: 0,
                    refundPercentage: wasConfirmed ? 100 : 0,
                    refundStatus: wasConfirmed
                      ? BookingRefundStatus.PENDING
                      : BookingRefundStatus.REFUNDED,
                    reason: 'Flight cancelled by airline',
                  },
                },
              },
              { new: true, runValidators: true, session },
            )
            .exec();
          if (!saved) continue;

          for (const segment of booking.segments) {
            await this.flightModel
              .updateOne(
                {
                  _id: segment.flightId,
                  'cabins.cabinClass': segment.cabinClass,
                },
                { $inc: { 'cabins.$.availableSeats': segment.seatCount } },
                { session },
              )
              .exec();
          }
          affected.push({ booking: saved, wasConfirmed });
        }
      });
    } finally {
      await session.endSession();
    }

    let failedRefunds = 0;
    for (const { booking, wasConfirmed } of affected) {
      if (wasConfirmed) {
        let refundResult:
          Awaited<ReturnType<PaymentsService['issueRefund']>> | undefined;
        try {
          const earliestDeparture = new Date(
            Math.min(
              ...booking.segments.map((segment) =>
                segment.departureTime.getTime(),
              ),
            ),
          );
          refundResult = await this.paymentsService.issueRefund({
            bookingType: PaymentBookingType.FLIGHT,
            bookingId: String(booking._id),
            userId: String(booking.user),
            totalAmount: booking.totalAmount,
            eventDate: earliestDeparture,
            tiers: flight.cancellationPolicy.map((tier) => ({
              daysBefore: tier.daysBeforeDeparture,
              refundPercentage: tier.refundPercentage,
            })),
            isProviderCancellation: true,
          });
        } catch {
          failedRefunds += 1;
          await this.bookingModel
            .updateOne(
              { _id: booking._id, status: BookingStatus.CANCELLED },
              {
                $set: {
                  'cancellation.refundStatus': BookingRefundStatus.FAILED,
                },
              },
            )
            .exec();
        }

        if (refundResult) {
          const refundStatus = this.toBookingRefundStatus(
            refundResult.refund?.status,
          );
          await this.bookingModel
            .updateOne(
              { _id: booking._id, status: BookingStatus.CANCELLED },
              {
                $set: {
                  'cancellation.refundAmount': refundResult.refundAmount,
                  'cancellation.refundPercentage':
                    refundResult.refundPercentage,
                  'cancellation.refundStatus': refundStatus,
                },
              },
            )
            .exec();
          if (refundStatus === BookingRefundStatus.FAILED) failedRefunds += 1;
        }
      }

      try {
        await this.notificationsService.createForUser({
          recipientId: booking.user,
          type: NotificationType.BOOKING_CANCELLED,
          title: 'Flight booking cancelled by airline',
          message: `Your flight booking ${booking.bookingReference} was cancelled because the airline cancelled a flight.`,
          data: {
            bookingType: PaymentBookingType.FLIGHT,
            bookingId: String(booking._id),
            bookingReference: booking.bookingReference,
            providerCancellation: true,
          },
        });
      } catch {
        // a notification failure must never break the cancellation
      }
    }

    return {
      flightId,
      status: FlightStatus.CANCELLED,
      alreadyCancelled: false,
      cancelledBookings: affected.length,
      failedRefunds,
    };
  }

  private toBookingRefundStatus(status?: RefundStatus): BookingRefundStatus {
    if (status === RefundStatus.REFUNDED) return BookingRefundStatus.REFUNDED;
    if (status === RefundStatus.FAILED) return BookingRefundStatus.FAILED;
    return BookingRefundStatus.PENDING;
  }
}
