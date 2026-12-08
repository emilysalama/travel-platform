import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Cron, CronExpression } from '@nestjs/schedule';
import { Model, Types } from 'mongoose';
import { BookingStatus } from '../common/enums';
import {
  FlightBooking,
  FlightBookingDocument,
} from '../flight-bookings/schemas/flight-booking.schema';
import { Flight, FlightDocument } from '../flights/schemas/flight.schema';
import {
  HotelBooking,
  HotelBookingDocument,
} from '../hotel-bookings/schemas/hotel-booking.schema';
import { PaymentBookingType } from './enums/payment.enums';
import { Payment, PaymentDocument } from './schemas/payment.schema';
import { StripeService } from './stripe.service';

/** How many open payments of expired bookings one run retries at most. */
const RETRY_BATCH_SIZE = 50;

@Injectable()
export class HoldExpiryService {
  private readonly logger = new Logger(HoldExpiryService.name);

  constructor(
    @InjectModel(FlightBooking.name)
    private readonly flightBookingModel: Model<FlightBookingDocument>,
    @InjectModel(Flight.name)
    private readonly flightModel: Model<FlightDocument>,
    @InjectModel(HotelBooking.name)
    private readonly hotelBookingModel: Model<HotelBookingDocument>,
    @InjectModel(Payment.name)
    private readonly paymentModel: Model<PaymentDocument>,
    private readonly stripeService: StripeService,
  ) {}

  @Cron(CronExpression.EVERY_MINUTE)
  async expireStaleHolds(): Promise<void> {
    const now = new Date();

    const [expiredFlights, expiredHotels] = await Promise.all([
      this.flightBookingModel
        .find({
          status: BookingStatus.PENDING_PAYMENT,
          expiresAt: { $lte: now },
        })
        .select('_id')
        .lean()
        .exec(),
      this.hotelBookingModel
        .find({
          status: BookingStatus.PENDING_PAYMENT,
          holdExpiresAt: { $lte: now },
        })
        .select('_id')
        .lean()
        .exec(),
    ]);

    for (const booking of expiredFlights) {
      const updated = await this.flightBookingModel.findOneAndUpdate(
        { _id: booking._id, status: BookingStatus.PENDING_PAYMENT },
        { $set: { status: BookingStatus.EXPIRED } },
      );
      if (updated) {
        for (const segment of updated.segments) {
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
        await this.cancelUnpaidPaymentIntent(
          PaymentBookingType.FLIGHT,
          booking._id,
        );
      }
    }

    for (const booking of expiredHotels) {
      const updated = await this.hotelBookingModel.findOneAndUpdate(
        { _id: booking._id, status: BookingStatus.PENDING_PAYMENT },
        { $set: { status: BookingStatus.EXPIRED } },
      );
      if (updated) {
        await this.cancelUnpaidPaymentIntent(
          PaymentBookingType.HOTEL,
          booking._id,
        );
      }
    }

    // Retry Stripe cancellations that failed in an earlier run.
    await this.retryOpenPaymentsOfExpiredBookings();
  }

  private async cancelUnpaidPaymentIntent(
    bookingType: PaymentBookingType,
    bookingId: Types.ObjectId,
  ): Promise<void> {
    const payments = await this.paymentModel
      .find({
        bookingType,
        bookingId,
        status: { $nin: ['succeeded', 'canceled'] },
      })
      .exec();

    for (const payment of payments) {
      await this.cancelOnStripe(payment);
    }
  }

  /**
   * Payments that are still open although their booking already expired.
   * They exist when an earlier Stripe cancel failed (Stripe unreachable,
   * or the run happened on a server without the right Stripe key).
   */
  private async retryOpenPaymentsOfExpiredBookings(): Promise<void> {
    const openPayments = await this.paymentModel
      .find({ status: { $nin: ['succeeded', 'canceled'] } })
      .limit(RETRY_BATCH_SIZE)
      .exec();

    for (const payment of openPayments) {
      const expired =
        payment.bookingType === PaymentBookingType.FLIGHT
          ? await this.flightBookingModel.exists({
              _id: payment.bookingId,
              status: BookingStatus.EXPIRED,
            })
          : await this.hotelBookingModel.exists({
              _id: payment.bookingId,
              status: BookingStatus.EXPIRED,
            });

      if (expired) {
        await this.cancelOnStripe(payment);
      }
    }
  }

  private isResourceMissingError(err: unknown): boolean {
    if (!err || typeof err !== 'object') return false;
    const candidate = err as {
      code?: unknown;
      statusCode?: unknown;
      raw?: { code?: unknown; statusCode?: unknown };
    };
    return (
      candidate.code === 'resource_missing' ||
      candidate.raw?.code === 'resource_missing' ||
      candidate.statusCode === 404 ||
      candidate.raw?.statusCode === 404
    );
  }

  /**
   * Cancels the PaymentIntent on Stripe. The local payment is only marked
   * canceled once Stripe confirms it (or reports resource_missing, e.g. from
   * another Stripe account on a shared DB), so transient errors retry.
   */
  private async cancelOnStripe(payment: PaymentDocument): Promise<void> {
    const paymentIntentId = payment.stripePaymentIntentId;

    try {
      await this.stripeService.cancelPaymentIntent(paymentIntentId);
      payment.status = 'canceled';
      await payment.save();
      return;
    } catch (err) {
      if (this.isResourceMissingError(err)) {
        payment.status = 'canceled';
        await payment.save();
        this.logger.warn(
          `PaymentIntent ${paymentIntentId} missing on Stripe (resource_missing); treating as nothing to cancel`,
        );
        return;
      }

      // The cancel also fails when the intent is already final on Stripe,
      // so check its real state before deciding.
      let stripeStatus: string | undefined;
      try {
        stripeStatus = (
          await this.stripeService.retrievePaymentIntent(paymentIntentId)
        ).status;
      } catch (retrieveErr) {
        if (this.isResourceMissingError(retrieveErr)) {
          payment.status = 'canceled';
          await payment.save();
          this.logger.warn(
            `PaymentIntent ${paymentIntentId} missing on Stripe (resource_missing); treating as nothing to cancel`,
          );
          return;
        }
        // Stripe unreachable, or this server has a different/no Stripe key.
      }

      if (stripeStatus === 'canceled') {
        payment.status = 'canceled';
        await payment.save();
        return;
      }

      if (stripeStatus === 'succeeded') {
        // Paid right at the end of the hold: record the truth instead of
        // pretending it was canceled, so the charge is visible for a refund.
        payment.status = 'succeeded';
        await payment.save();
        this.logger.error(
          `PaymentIntent ${paymentIntentId} succeeded after its booking expired; it needs a refund`,
        );
        return;
      }

      this.logger.warn(
        `Could not cancel PaymentIntent ${paymentIntentId}, will retry next run: ${
          err instanceof Error ? err.message : 'unknown error'
        }`,
      );
    }
  }
}