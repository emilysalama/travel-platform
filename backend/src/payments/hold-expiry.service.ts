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
      try {
        await this.stripeService.cancelPaymentIntent(
          payment.stripePaymentIntentId,
        );
      } catch (err) {
        this.logger.warn(
          `Could not cancel PaymentIntent ${payment.stripePaymentIntentId}: ${
            err instanceof Error ? err.message : 'unknown error'
          }`,
        );
      }
      payment.status = 'canceled';
      await payment.save();
    }
  }
}
