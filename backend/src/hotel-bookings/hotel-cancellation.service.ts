import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import type { AuthUser } from '../auth/auth-user.interface';
import { BookingStatus } from '../common/enums';
import { HotelPolicy, HotelPolicyDocument } from '../hotels/schemas/hotel-policy.schema';
import { NotificationsService } from '../notifications/notifications.service';
import { NotificationType } from '../notifications/schemas/notification.schema';
import { PaymentBookingType } from '../payments/enums/payment.enums';
import { PaymentsService } from '../payments/payments.service';
import { calculateRefund, CancellationTier } from '../payments/utils/refund-calculator';
import { HotelBooking, HotelBookingDocument } from './schemas/hotel-booking.schema';


export interface RefundPreview {
  reservationId: string;
  reference?: string;
  totalPrice: number;
  checkIn: Date;
  daysRemaining: number;
  refundPercentage: number;
  refundAmount: number;
  tiers: CancellationTier[];
}

/** HTL-21: cancel a whole Confirmed reservation before check-in, with refund (PAY-03). */
@Injectable()
export class HotelCancellationService {
  private readonly logger = new Logger(HotelCancellationService.name);

  constructor(
    @InjectModel(HotelBooking.name)
    private readonly bookingModel: Model<HotelBookingDocument>,
    @InjectModel(HotelPolicy.name)
    private readonly policyModel: Model<HotelPolicyDocument>,
    private readonly moduleRef: ModuleRef,
    @Optional() private readonly notifications?: NotificationsService,
  ) {}

  /** The refund the user would get if they cancelled right now (HTL-21: shown before cancelling). */
  async preview(id: string, user: AuthUser, now = new Date()): Promise<RefundPreview> {
    const booking = await this.loadCancellable(id, user, now);
    return this.computePreview(booking, now);
  }

  async cancel(id: string, user: AuthUser, now = new Date()) {
    const booking = await this.loadCancellable(id, user, now);
    const preview = await this.computePreview(booking, now);

    // Atomic: only one request can flip a Confirmed reservation that has not started.
    // Once Cancelled, the rooms are free again (availability only counts Confirmed / live holds).
    const cancelled = await this.bookingModel
      .findOneAndUpdate(
        {
          _id: booking._id,
          userId: booking.userId,
          status: BookingStatus.CONFIRMED,
          checkIn: { $gt: now },
        },
        {
          $set: {
            status: BookingStatus.CANCELLED,
            cancelledAt: now,
            refundAmount: preview.refundAmount,
            refundPercentage: preview.refundPercentage,
          },
        },
        { new: true },
      )
      .exec();
    if (!cancelled) {
      throw new ConflictException('This reservation can no longer be cancelled');
    }

    // PAY-03: Stripe refund + refund record + refund notification (M6)
    let refund: unknown = null;
    let refundWarning: string | undefined;
    if (preview.refundAmount > 0) {
      try {
        const payments = await this.paymentsService();
        const result = await payments.issueRefund({
          bookingType: PaymentBookingType.HOTEL,
          bookingId: String(cancelled._id),
          userId: String(cancelled.userId),
          totalAmount: cancelled.totalPrice,
          eventDate: cancelled.checkIn,
          tiers: preview.tiers,
        });
        refund = result.refund;
      } catch (err) {
        refundWarning = err instanceof Error ? err.message : 'Refund could not be issued';
        this.logger.error(`Refund failed for hotel reservation ${cancelled._id}: ${refundWarning}`);
      }
    }

    await this.notifications?.createForUser({
      recipientId: cancelled.userId,
      type: NotificationType.BOOKING_CANCELLED,
      title: 'Hotel reservation cancelled',
      message: `Your hotel reservation ${cancelled.reference ?? ''} was cancelled.`.replace('  ', ' '),
      data: {
        bookingType: 'hotel',
        bookingId: String(cancelled._id),
        bookingReference: cancelled.reference,
        refundAmount: preview.refundAmount,
        refundPercentage: preview.refundPercentage,
      },
    });

    return {
      reservationId: String(cancelled._id),
      reference: cancelled.reference,
      status: cancelled.status,
      cancelledAt: cancelled.cancelledAt,
      refundPercentage: preview.refundPercentage,
      refundAmount: preview.refundAmount,
      refund,
      ...(refundWarning ? { refundWarning } : {}),
    };
  }

  // ---------------------------------------------------------------------------

  /** Loads the reservation and enforces: exists, own, Confirmed, before check-in. */
  private async loadCancellable(id: string, user: AuthUser, now: Date) {
    if (!Types.ObjectId.isValid(id)) {
      throw new NotFoundException('Hotel reservation not found');
    }
    const booking = await this.bookingModel.findById(id).exec();
    if (!booking) throw new NotFoundException('Hotel reservation not found');
    if (String(booking.userId) !== user.id) {
      throw new ForbiddenException('You can only cancel your own reservations');
    }
    if (booking.status !== BookingStatus.CONFIRMED) {
      throw new BadRequestException('Only Confirmed reservations can be cancelled');
    }
    if (booking.checkIn.getTime() <= now.getTime()) {
      throw new BadRequestException('A reservation can only be cancelled before its check-in date');
    }
    return booking;
  }

  /** Tiers come from the hotel's policy (HTL-10); the refund is taken on the full total. */
  private async computePreview(booking: HotelBookingDocument, now: Date): Promise<RefundPreview> {
    const policy = await this.policyModel.findOne({ hotelId: booking.hotelId }).lean().exec();
    const tiers: CancellationTier[] = (policy?.cancellationTiers ?? []).map((t) => ({
      daysBefore: t.daysBefore,
      refundPercentage: t.refundPercentage,
    }));
    const result = calculateRefund({
      totalAmount: booking.totalPrice,
      eventDate: booking.checkIn,
      tiers,
      cancellationDate: now,
    });
    return {
      reservationId: String(booking._id),
      reference: booking.reference,
      totalPrice: booking.totalPrice,
      checkIn: booking.checkIn,
      daysRemaining: result.daysRemaining,
      refundPercentage: result.refundPercentage,
      refundAmount: result.refundAmount,
      tiers,
    };
  }

  /**
   * PaymentsModule already imports this module, so importing it back would be a
   * circular dependency. Resolve the service lazily instead.
   */
  protected async paymentsService(): Promise<PaymentsService> {
    return this.moduleRef.get(PaymentsService, { strict: false });
  }
}
