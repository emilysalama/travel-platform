import {
  BadRequestException,
  ConflictException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { Connection, Model, Types } from 'mongoose';
import type Stripe from 'stripe';
import type { AuthUser } from '../auth/auth-user.interface';
import { assertOwnerOrAdmin } from '../auth/ownership';
import { BookingStatus } from '../common/enums';
import {
  FlightBooking,
  FlightBookingDocument,
} from '../flight-bookings/schemas/flight-booking.schema';
import { Flight, FlightDocument } from '../flights/schemas/flight.schema';
import { HotelBookingsService } from '../hotel-bookings/hotel-bookings.service';
import {
  HotelBooking,
  HotelBookingDocument,
} from '../hotel-bookings/schemas/hotel-booking.schema';
import {
  CreateNotificationInput,
  NotificationsService,
} from '../notifications/notifications.service';
import { NotificationType } from '../notifications/schemas/notification.schema';
import { CreatePaymentDto } from './dto/create-payment.dto';
import {
  PaymentBookingType,
  RefundReason,
  RefundStatus,
} from './enums/payment.enums';
import { Payment, PaymentDocument } from './schemas/payment.schema';
import {
  PolicyAcceptance,
  PolicyAcceptanceDocument,
} from './schemas/policy-acceptance.schema';
import { Refund, RefundDocument } from './schemas/refund.schema';
import { StripeService } from './stripe.service';
import { formatMoneyLabel } from './utils/format-money';
import { calculateRefund, CancellationTier } from './utils/refund-calculator';
import { allocateRefund, roundMoney } from './utils/refund-allocation';

export const PLATFORM_CURRENCY = 'EGP';

interface NormalizedBooking {
  id: string;
  bookingType: PaymentBookingType;
  ownerId: Types.ObjectId;
  status: BookingStatus;
  totalAmount: number;
  currency: string;
  expiresAt?: Date;
  reference?: string;
  policyAcceptedAt?: Date;
  flightSegments?: Array<{ flightId: Types.ObjectId; cabinClass: string }>;
  hotelId?: Types.ObjectId;
}

interface HotelPolicyLean {
  checkInTime?: string;
  checkOutTime?: string;
  cancellationTiers?: CancellationTier[];
}

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    @InjectModel(Payment.name)
    private readonly paymentModel: Model<PaymentDocument>,
    @InjectModel(Refund.name)
    private readonly refundModel: Model<RefundDocument>,
    @InjectModel(PolicyAcceptance.name)
    private readonly policyAcceptanceModel: Model<PolicyAcceptanceDocument>,
    @InjectModel(FlightBooking.name)
    private readonly flightBookingModel: Model<FlightBookingDocument>,
    @InjectModel(Flight.name)
    private readonly flightModel: Model<FlightDocument>,
    @InjectModel(HotelBooking.name)
    private readonly hotelBookingModel: Model<HotelBookingDocument>,
    @InjectConnection()
    private readonly connection: Connection,
    private readonly stripeService: StripeService,
    private readonly hotelBookingsService: HotelBookingsService,
    private readonly notificationsService: NotificationsService,
  ) {}

  private assertValidObjectId(id: string, label = 'ID'): Types.ObjectId {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException(`Invalid ${label}`);
    }
    return new Types.ObjectId(id);
  }

  private async getBookingOrThrow(
    bookingType: PaymentBookingType,
    bookingId: string,
  ): Promise<NormalizedBooking> {
    const objectId = this.assertValidObjectId(bookingId, 'booking ID');

    if (bookingType === PaymentBookingType.FLIGHT) {
      const doc = await this.flightBookingModel.findById(objectId).exec();
      if (!doc) throw new NotFoundException('Flight booking not found');
      return {
        id: doc._id.toString(),
        bookingType,
        ownerId: doc.user,
        status: doc.status,
        totalAmount: doc.totalAmount,
        currency: doc.currency || PLATFORM_CURRENCY,
        expiresAt: doc.expiresAt,
        reference: doc.bookingReference,
        policyAcceptedAt: doc.policyAcceptedAt,
        flightSegments: doc.segments.map((s) => ({
          flightId: s.flightId,
          cabinClass: s.cabinClass,
        })),
      };
    }

    const doc = await this.hotelBookingModel.findById(objectId).exec();
    if (!doc) throw new NotFoundException('Hotel reservation not found');
    return {
      id: doc._id.toString(),
      bookingType,
      ownerId: doc.userId,
      status: doc.status,
      totalAmount: doc.totalPrice,
      currency: PLATFORM_CURRENCY,
      expiresAt: doc.holdExpiresAt,
      reference: doc.reference,
      policyAcceptedAt: doc.policiesAcceptedAt,
      hotelId: doc.hotelId,
    };
  }

  private assertHoldActive(booking: NormalizedBooking): void {
    if (booking.status !== BookingStatus.PENDING_PAYMENT) {
      throw new BadRequestException(
        `Booking is in ${booking.status} status and cannot be paid`,
      );
    }
    if (booking.expiresAt && booking.expiresAt.getTime() <= Date.now()) {
      throw new BadRequestException('Booking hold has expired');
    }
  }

  /**
   * PAY-02: Display provider policies before payment.
   */
  async getBookingPolicies(
    bookingType: PaymentBookingType,
    bookingId: string,
    user: AuthUser,
  ) {
    const booking = await this.getBookingOrThrow(bookingType, bookingId);
    assertOwnerOrAdmin(user, booking.ownerId, { asNotFound: true });

    const acceptance = await this.policyAcceptanceModel
      .findOne({
        bookingType,
        bookingId: new Types.ObjectId(booking.id),
      })
      .lean()
      .exec();

    const accepted = Boolean(acceptance || booking.policyAcceptedAt);
    const acceptedAt =
      acceptance?.acceptedAt ?? booking.policyAcceptedAt ?? null;

    if (bookingType === PaymentBookingType.FLIGHT) {
      const policies = await this.loadFlightPolicies(
        booking.flightSegments ?? [],
      );
      return {
        bookingType,
        bookingId: booking.id,
        accepted,
        acceptedAt,
        policies,
      };
    }

    const policies = await this.loadHotelPolicies(booking.hotelId);
    return {
      bookingType,
      bookingId: booking.id,
      accepted,
      acceptedAt,
      policies,
    };
  }

  private async loadFlightPolicies(
    segments: Array<{ flightId: Types.ObjectId; cabinClass: string }>,
  ) {
    if (segments.length === 0) {
      return { cancellationTiers: [], baggagePolicy: null };
    }

    const flights = await this.flightModel
      .find({ _id: { $in: segments.map((s) => s.flightId) } })
      .lean()
      .exec();
    const flightMap = new Map(flights.map((f) => [f._id.toString(), f]));

    const outboundSeg = segments[0];
    const outboundFlight = flightMap.get(outboundSeg.flightId.toString());

    const cancellationTiers = (outboundFlight?.cancellationPolicy ?? [])
      .map((t) => ({
        daysBefore: t.daysBeforeDeparture,
        refundPercentage: t.refundPercentage,
      }))
      .sort((a, b) => b.daysBefore - a.daysBefore);

    const segmentBaggage = segments.map((seg, index) => {
      const flight = flightMap.get(seg.flightId.toString());
      const cabin = flight?.cabins.find(
        (c) => String(c.cabinClass) === seg.cabinClass,
      );
      return {
        segment: index === 0 ? 'outbound' : 'return',
        flightNumber: flight?.flightNumber ?? null,
        cabinClass: seg.cabinClass,
        freeBaggageCount: cabin?.freeBaggageCount ?? 0,
        baggageMaxWeightKg: cabin?.baggageMaxWeightKg ?? 0,
        extraBagPrice: flight?.extraBagPrice ?? 0,
        maxExtraBagsPerPassenger: flight?.maxExtraBagsPerPassenger ?? 0,
      };
    });

    return {
      cancellationTiers,
      baggagePolicy: segmentBaggage[0] ?? null,
      segmentBaggage,
    };
  }

  private async loadHotelPolicies(hotelId?: Types.ObjectId) {
    const policyModel = this.connection.models['HotelPolicy'];
    if (!policyModel || !hotelId) {
      return {
        cancellationTiers: [],
        checkInTime: null,
        checkOutTime: null,
      };
    }

    const doc = (await policyModel
      .findOne({ hotelId })
      .lean()
      .exec()) as HotelPolicyLean | null;

    const cancellationTiers = [...(doc?.cancellationTiers ?? [])].sort(
      (a, b) => b.daysBefore - a.daysBefore,
    );

    return {
      cancellationTiers,
      checkInTime: doc?.checkInTime ?? null,
      checkOutTime: doc?.checkOutTime ?? null,
    };
  }

  async acceptPolicies(
    bookingType: PaymentBookingType,
    bookingId: string,
    user: AuthUser,
  ) {
    const booking = await this.getBookingOrThrow(bookingType, bookingId);
    assertOwnerOrAdmin(user, booking.ownerId, { asNotFound: true });
    this.assertHoldActive(booking);

    const acceptedAt = new Date();
    const bookingObjectId = new Types.ObjectId(booking.id);

    await this.policyAcceptanceModel.findOneAndUpdate(
      { bookingType, bookingId: bookingObjectId },
      {
        $set: {
          userId: new Types.ObjectId(user.id),
          acceptedAt,
        },
      },
      { upsert: true, new: true },
    );

    if (bookingType === PaymentBookingType.FLIGHT) {
      await this.flightBookingModel.updateOne(
        { _id: bookingObjectId },
        { $set: { policyAcceptedAt: acceptedAt } },
      );
    } else {
      await this.hotelBookingModel.updateOne(
        { _id: bookingObjectId },
        { $set: { policiesAcceptedAt: acceptedAt } },
      );
    }

    return {
      bookingType,
      bookingId: booking.id,
      accepted: true,
      acceptedAt,
    };
  }

  async createPayment(dto: CreatePaymentDto, user: AuthUser) {
    const booking = await this.getBookingOrThrow(
      dto.bookingType,
      dto.bookingId,
    );
    assertOwnerOrAdmin(user, booking.ownerId, { asNotFound: true });
    this.assertHoldActive(booking);

    const bookingObjectId = new Types.ObjectId(booking.id);

    const acceptance = await this.policyAcceptanceModel
      .findOne({ bookingType: dto.bookingType, bookingId: bookingObjectId })
      .lean()
      .exec();

    if (!acceptance && !booking.policyAcceptedAt) {
      throw new BadRequestException(
        'Provider policies must be accepted before proceeding to payment',
      );
    }

    const existing = await this.paymentModel
      .findOne({ bookingType: dto.bookingType, bookingId: bookingObjectId })
      .sort({ createdAt: -1 })
      .exec();

    if (existing?.status === 'succeeded') {
      throw new ConflictException('This booking has already been paid');
    }

    if (
      existing &&
      [
        'requires_payment_method',
        'requires_confirmation',
        'processing',
      ].includes(existing.status)
    ) {
      const existingPi = await this.stripeService.retrievePaymentIntent(
        existing.stripePaymentIntentId,
      );
      if (
        existingPi.status !== 'canceled' &&
        existingPi.status !== 'succeeded'
      ) {
        return {
          id: existing._id.toString(),
          bookingType: existing.bookingType,
          bookingId: existing.bookingId.toString(),
          stripePaymentIntentId: existing.stripePaymentIntentId,
          amount: existing.amount,
          currency: existing.currency,
          status: existingPi.status,
          clientSecret: existingPi.client_secret,
        };
      }
    }

    const pi = await this.stripeService.createPaymentIntent({
      amountMajorUnits: booking.totalAmount,
      currency: PLATFORM_CURRENCY,
      metadata: {
        bookingType: dto.bookingType,
        bookingId: booking.id,
        userId: user.id,
      },
    });

    const payment = await this.paymentModel.create({
      bookingType: dto.bookingType,
      bookingId: bookingObjectId,
      userId: new Types.ObjectId(user.id),
      stripePaymentIntentId: pi.id,
      amount: booking.totalAmount,
      currency: PLATFORM_CURRENCY,
      status: pi.status,
    });

    if (dto.bookingType === PaymentBookingType.FLIGHT) {
      await this.flightBookingModel.updateOne(
        { _id: bookingObjectId },
        { $set: { paymentId: pi.id } },
      );
    }

    return {
      id: payment._id.toString(),
      bookingType: payment.bookingType,
      bookingId: payment.bookingId.toString(),
      stripePaymentIntentId: payment.stripePaymentIntentId,
      amount: payment.amount,
      currency: payment.currency,
      status: payment.status,
      clientSecret: pi.client_secret,
    };
  }

  async retryPayment(paymentId: string, user: AuthUser) {
    const paymentObjectId = this.assertValidObjectId(paymentId, 'payment ID');
    const payment = await this.paymentModel.findById(paymentObjectId).exec();
    if (!payment) throw new NotFoundException('Payment not found');

    assertOwnerOrAdmin(user, payment.userId, { asNotFound: true });

    if (payment.status === 'succeeded') {
      throw new BadRequestException('Payment has already succeeded');
    }

    const booking = await this.getBookingOrThrow(
      payment.bookingType,
      payment.bookingId.toString(),
    );
    this.assertHoldActive(booking);

    const existingPi = await this.stripeService.retrievePaymentIntent(
      payment.stripePaymentIntentId,
    );

    if (existingPi.status === 'succeeded') {
      payment.status = 'succeeded';
      await payment.save();
      throw new ConflictException('Payment has already succeeded');
    }

    if (existingPi.status !== 'canceled') {
      payment.status = existingPi.status;
      await payment.save();
      return {
        id: payment._id.toString(),
        bookingType: payment.bookingType,
        bookingId: payment.bookingId.toString(),
        stripePaymentIntentId: payment.stripePaymentIntentId,
        amount: payment.amount,
        currency: payment.currency,
        status: payment.status,
        clientSecret: existingPi.client_secret,
      };
    }

    const freshPi = await this.stripeService.createPaymentIntent({
      amountMajorUnits: booking.totalAmount,
      currency: PLATFORM_CURRENCY,
      metadata: {
        bookingType: payment.bookingType,
        bookingId: payment.bookingId.toString(),
        userId: user.id,
      },
    });

    payment.stripePaymentIntentId = freshPi.id;
    payment.status = freshPi.status;
    await payment.save();

    return {
      id: payment._id.toString(),
      bookingType: payment.bookingType,
      bookingId: payment.bookingId.toString(),
      stripePaymentIntentId: payment.stripePaymentIntentId,
      amount: payment.amount,
      currency: payment.currency,
      status: payment.status,
      clientSecret: freshPi.client_secret,
    };
  }

  async getPaymentById(paymentId: string, user: AuthUser) {
    const paymentObjectId = this.assertValidObjectId(paymentId, 'payment ID');
    const payment = await this.paymentModel
      .findById(paymentObjectId)
      .lean()
      .exec();
    if (!payment) throw new NotFoundException('Payment not found');

    assertOwnerOrAdmin(user, payment.userId, { asNotFound: true });

    return {
      id: payment._id.toString(),
      bookingType: payment.bookingType,
      bookingId: payment.bookingId.toString(),
      stripePaymentIntentId: payment.stripePaymentIntentId,
      amount: payment.amount,
      currency: payment.currency,
      status: payment.status,
      createdAt: payment.createdAt,
      updatedAt: payment.updatedAt,
    };
  }

  async handleWebhook(
    rawBody: Buffer | undefined,
    signature: string | undefined,
  ) {
    if (!rawBody) {
      throw new InternalServerErrorException(
        'Raw request body unavailable; ensure NestFactory.create uses { rawBody: true }',
      );
    }
    if (!signature) {
      throw new BadRequestException('Missing stripe-signature header');
    }

    const event = this.stripeService.constructWebhookEvent(rawBody, signature);

    switch (event.type) {
      case 'payment_intent.succeeded': {
        await this.onPaymentSucceeded(event.data.object);
        break;
      }
      case 'payment_intent.payment_failed': {
        const pi = event.data.object;
        await this.paymentModel.updateOne(
          { stripePaymentIntentId: pi.id, status: { $ne: 'succeeded' } },
          { $set: { status: 'failed' } },
        );
        break;
      }
      case 'payment_intent.canceled': {
        const pi = event.data.object;
        await this.paymentModel.updateOne(
          { stripePaymentIntentId: pi.id, status: { $ne: 'succeeded' } },
          { $set: { status: 'canceled' } },
        );
        break;
      }
      case 'charge.refund.updated': {
        const refundObj = event.data.object;
        const mapped =
          refundObj.status === 'succeeded'
            ? RefundStatus.REFUNDED
            : refundObj.status === 'failed'
              ? RefundStatus.FAILED
              : RefundStatus.PENDING;
        await this.refundModel.updateOne(
          { stripeRefundId: refundObj.id },
          { $set: { status: mapped } },
        );
        break;
      }
      default:
        break;
    }

    return { received: true };
  }

  private async onPaymentSucceeded(pi: Stripe.PaymentIntent): Promise<void> {
    const payment = await this.paymentModel
      .findOne({ stripePaymentIntentId: pi.id })
      .exec();

    if (!payment) {
      this.logger.warn(`Webhook received for unknown PaymentIntent ${pi.id}`);
      return;
    }

    const wasAlreadySucceeded = payment.status === 'succeeded';
    if (!wasAlreadySucceeded) {
      payment.status = 'succeeded';
      await payment.save();
    }

    const now = new Date();
    let newlyConfirmed = false;
    let confirmedReference: string | undefined;

    if (payment.bookingType === PaymentBookingType.FLIGHT) {
      const updated = await this.flightBookingModel.findOneAndUpdate(
        { _id: payment.bookingId, status: BookingStatus.PENDING_PAYMENT },
        {
          $set: {
            status: BookingStatus.CONFIRMED,
            paidAt: now,
            paymentId: pi.id,
          },
        },
        { new: true },
      );
      if (updated) {
        newlyConfirmed = true;
        confirmedReference = updated.bookingReference;
      }
    } else {
      const result = await this.hotelBookingsService.confirmBooking(
        payment.bookingId.toString(),
      );
      if (result && result.status === BookingStatus.CONFIRMED) {
        if (!wasAlreadySucceeded) {
          newlyConfirmed = true;
          confirmedReference = result.reference;
        }
      } else if (result && result.status === BookingStatus.EXPIRED) {
        // Payment landed after the 10-min hold expired: refund automatically
        this.logger.warn(
          `PaymentIntent ${pi.id} succeeded after hotel hold ${payment.bookingId.toString()} expired; issuing automatic refund`,
        );
        await this.issueRefund({
          bookingType: PaymentBookingType.HOTEL,
          bookingId: payment.bookingId.toString(),
          userId: payment.userId.toString(),
          totalAmount: payment.amount,
          eventDate: now,
          tiers: [],
          isProviderCancellation: true,
        });
      }
    }

    if (newlyConfirmed) {
      await this.safeNotify({
        recipientId: payment.userId,
        type: NotificationType.BOOKING_CONFIRMED,
        title: 'Booking confirmed',
        message: `Your ${payment.bookingType} booking${confirmedReference ? ` (${confirmedReference})` : ''} has been confirmed.`,
        data: {
          bookingType: payment.bookingType,
          bookingId: payment.bookingId.toString(),
          reference: confirmedReference,
          amount: payment.amount,
          currency: payment.currency,
        },
      });
    }
  }

  async issueRefund(params: {
    bookingType: PaymentBookingType;
    bookingId: string;
    userId: string;
    totalAmount: number;
    eventDate: Date;
    tiers: CancellationTier[];
    isProviderCancellation?: boolean;
  }) {
    const calc = calculateRefund({
      totalAmount: params.totalAmount,
      eventDate: params.eventDate,
      tiers: params.tiers,
      isProviderCancellation: params.isProviderCancellation,
    });

    if (calc.refundAmount <= 0) {
      return {
        refundRequired: false,
        refundPercentage: 0,
        refundAmount: 0,
        refund: null,
      };
    }

    const bookingObjectId = this.assertValidObjectId(
      params.bookingId,
      'booking ID',
    );
    const payment = await this.paymentModel
      .findOne({
        bookingType: params.bookingType,
        bookingId: bookingObjectId,
        status: 'succeeded',
      })
      .exec();

    if (!payment) {
      throw new NotFoundException(
        'No succeeded payment found for this booking to refund',
      );
    }

    const refundDoc = await this.refundModel.create({
      bookingType: params.bookingType,
      bookingId: bookingObjectId,
      paymentId: payment._id,
      userId: new Types.ObjectId(params.userId),
      amount: calc.refundAmount,
      currency: payment.currency,
      status: RefundStatus.PENDING,
      reason: params.isProviderCancellation
        ? RefundReason.PROVIDER_CANCELLATION
        : RefundReason.USER_CANCELLATION,
    });

    try {
      const outcome = await this.refundAcrossPayments(
        params.bookingType,
        bookingObjectId,
        payment,
        calc.refundAmount,
        refundDoc._id,
      );

      refundDoc.stripeRefundId = outcome.stripeRefundId;
      refundDoc.status = outcome.status;
      await refundDoc.save();
    } catch (err) {
      refundDoc.status = RefundStatus.FAILED;
      refundDoc.failureReason =
        err instanceof Error ? err.message : 'Stripe refund failed';
      await refundDoc.save();
    }

    await this.safeNotify({
      recipientId: new Types.ObjectId(params.userId),
      type: NotificationType.REFUND,
      title: 'Refund update',
      message: `A refund of ${this.formatMoney(refundDoc.amount, refundDoc.currency)} for your ${params.bookingType} booking is ${refundDoc.status}.`,
      data: {
        refundId: refundDoc._id.toString(),
        bookingType: params.bookingType,
        bookingId: params.bookingId,
        amount: refundDoc.amount,
        currency: refundDoc.currency,
        status: refundDoc.status,
      },
    });

    return {
      refundRequired: true,
      refundPercentage: calc.refundPercentage,
      refundAmount: calc.refundAmount,
      refund: refundDoc,
    };
  }

  private toRefundStatus(
    stripeStatus: string | null | undefined,
  ): RefundStatus {
    return stripeStatus === 'succeeded'
      ? RefundStatus.REFUNDED
      : stripeStatus === 'failed'
        ? RefundStatus.FAILED
        : RefundStatus.PENDING;
  }

  /** Amount already refunded per payment (Failed refunds excluded). */
  private async refundedByPayment(
    bookingType: PaymentBookingType,
    bookingId: Types.ObjectId,
    excludeRefundId?: Types.ObjectId,
  ): Promise<Map<string, number>> {
    const refunds = await this.refundModel
      .find({
        bookingType,
        bookingId,
        status: { $ne: RefundStatus.FAILED },
        ...(excludeRefundId ? { _id: { $ne: excludeRefundId } } : {}),
      })
      .lean()
      .exec();
    const totals = new Map<string, number>();
    for (const refund of refunds ?? []) {
      const key = refund.paymentId.toString();
      totals.set(key, roundMoney((totals.get(key) ?? 0) + refund.amount));
    }
    return totals;
  }

  /**
   * Refunds `amount` for a booking. A booking with one payment (every hotel
   * booking and every flight booking that was never changed) is refunded from
   * that payment exactly as before. A flight booking changed to a higher fare
   * (FLT-27) also has fare-difference payments, so the refund is split over
   * all of its payments.
   */
  private async refundAcrossPayments(
    bookingType: PaymentBookingType,
    bookingId: Types.ObjectId,
    primary: PaymentDocument,
    amount: number,
    excludeRefundId?: Types.ObjectId,
  ): Promise<{ stripeRefundId?: string; status: RefundStatus }> {
    const others =
      bookingType === PaymentBookingType.FLIGHT
        ? await this.paymentModel
            .find({
              bookingType,
              bookingId,
              status: 'succeeded',
              _id: { $ne: primary._id },
            })
            .sort({ createdAt: 1 })
            .exec()
        : [];

    if (!others || others.length === 0) {
      const stripeRefund = await this.stripeService.createRefund({
        paymentIntentId: primary.stripePaymentIntentId,
        amountMajorUnits: amount,
      });
      return {
        stripeRefundId: stripeRefund.id,
        status: this.toRefundStatus(stripeRefund.status),
      };
    }

    const payments = [primary, ...others];
    const refunded = await this.refundedByPayment(
      bookingType,
      bookingId,
      excludeRefundId,
    );
    const { parts, unallocated } = allocateRefund(
      payments.map((p) => ({ id: p._id.toString(), amount: p.amount })),
      refunded,
      amount,
    );
    if (unallocated > 0) {
      throw new Error(
        `Refund of ${formatMoneyLabel(amount, primary.currency)} is more than the booking's payments can cover`,
      );
    }

    const stripeIds: string[] = [];
    const statuses: RefundStatus[] = [];
    for (const part of parts) {
      const source = payments.find((p) => p._id.toString() === part.paymentId)!;
      const stripeRefund = await this.stripeService.createRefund({
        paymentIntentId: source.stripePaymentIntentId,
        amountMajorUnits: part.amount,
      });
      stripeIds.push(stripeRefund.id);
      statuses.push(this.toRefundStatus(stripeRefund.status));
    }

    return {
      stripeRefundId: stripeIds[0],
      status: statuses.includes(RefundStatus.FAILED)
        ? RefundStatus.FAILED
        : statuses.every((s) => s === RefundStatus.REFUNDED)
          ? RefundStatus.REFUNDED
          : RefundStatus.PENDING,
    };
  }

  /** FLT-27: true when a PaymentIntent is already stored as a payment. */
  async isPaymentIntentRecorded(paymentIntentId: string): Promise<boolean> {
    return Boolean(
      await this.paymentModel.exists({
        stripePaymentIntentId: paymentIntentId,
      }),
    );
  }

  /** FLT-27: stores a succeeded fare-difference payment of a flight change. */
  async recordFlightChangePayment(params: {
    bookingId: string;
    userId: string;
    paymentIntentId: string;
    amount: number;
    currency: string;
  }): Promise<PaymentDocument> {
    return this.paymentModel.create({
      bookingType: PaymentBookingType.FLIGHT,
      bookingId: this.assertValidObjectId(params.bookingId, 'booking ID'),
      userId: new Types.ObjectId(params.userId),
      stripePaymentIntentId: params.paymentIntentId,
      amount: roundMoney(params.amount),
      currency: (params.currency || PLATFORM_CURRENCY).toUpperCase(),
      status: 'succeeded',
    });
  }

  /**
   * FLT-27: refunds the fare difference when a flight booking is changed to a
   * cheaper flight. Recorded as Refund documents (PAY-03) with a notification.
   */
  async issueFlightChangeRefund(params: {
    bookingId: string;
    userId: string;
    amount: number;
    bookingReference?: string;
  }): Promise<{ status: RefundStatus; refunds: RefundDocument[] }> {
    const bookingObjectId = this.assertValidObjectId(
      params.bookingId,
      'booking ID',
    );
    const payments = await this.paymentModel
      .find({
        bookingType: PaymentBookingType.FLIGHT,
        bookingId: bookingObjectId,
        status: 'succeeded',
      })
      .sort({ createdAt: 1 })
      .exec();
    if (!payments || payments.length === 0) {
      throw new NotFoundException(
        'No succeeded payment found for this booking to refund',
      );
    }

    const currency = payments[0].currency;
    const refunded = await this.refundedByPayment(
      PaymentBookingType.FLIGHT,
      bookingObjectId,
    );
    const { parts, unallocated } = allocateRefund(
      payments.map((p) => ({ id: p._id.toString(), amount: p.amount })),
      refunded,
      params.amount,
    );
    if (unallocated > 0) {
      parts.push({
        paymentId: payments[0]._id.toString(),
        amount: unallocated,
      });
    }

    const refunds: RefundDocument[] = [];
    for (const part of parts) {
      const source = payments.find((p) => p._id.toString() === part.paymentId)!;
      const refundDoc = await this.refundModel.create({
        bookingType: PaymentBookingType.FLIGHT,
        bookingId: bookingObjectId,
        paymentId: source._id,
        userId: new Types.ObjectId(params.userId),
        amount: part.amount,
        currency,
        status: RefundStatus.PENDING,
        reason: RefundReason.FLIGHT_CHANGE,
      });
      try {
        const stripeRefund = await this.stripeService.createRefund({
          paymentIntentId: source.stripePaymentIntentId,
          amountMajorUnits: part.amount,
        });
        refundDoc.stripeRefundId = stripeRefund.id;
        refundDoc.status = this.toRefundStatus(stripeRefund.status);
      } catch (err) {
        refundDoc.status = RefundStatus.FAILED;
        refundDoc.failureReason =
          err instanceof Error ? err.message : 'Stripe refund failed';
      }
      await refundDoc.save();
      refunds.push(refundDoc);
    }

    const statuses = refunds.map((r) => r.status);
    const status = statuses.includes(RefundStatus.FAILED)
      ? RefundStatus.FAILED
      : statuses.every((s) => s === RefundStatus.REFUNDED)
        ? RefundStatus.REFUNDED
        : RefundStatus.PENDING;

    await this.safeNotify({
      recipientId: new Types.ObjectId(params.userId),
      type: NotificationType.REFUND,
      title: 'Refund update',
      message: `A refund of ${formatMoneyLabel(params.amount, currency)} for your flight change${
        params.bookingReference ? ` (${params.bookingReference})` : ''
      } is ${status}.`,
      data: {
        refundId: refunds[0]?._id.toString(),
        bookingType: PaymentBookingType.FLIGHT,
        bookingId: params.bookingId,
        amount: roundMoney(params.amount),
        currency,
        status,
      },
    });

    return { status, refunds };
  }

  async getRefundById(refundId: string, user: AuthUser) {
    const objectId = this.assertValidObjectId(refundId, 'refund ID');
    const refund = await this.refundModel.findById(objectId).lean().exec();
    if (!refund) throw new NotFoundException('Refund not found');

    assertOwnerOrAdmin(user, refund.userId, { asNotFound: true });

    return {
      id: refund._id.toString(),
      bookingType: refund.bookingType,
      bookingId: refund.bookingId.toString(),
      paymentId: refund.paymentId.toString(),
      stripeRefundId: refund.stripeRefundId,
      amount: refund.amount,
      currency: refund.currency,
      status: refund.status,
      reason: refund.reason,
      failureReason: refund.failureReason,
      createdAt: refund.createdAt,
      updatedAt: refund.updatedAt,
    };
  }

  async getRefundByBooking(bookingType: PaymentBookingType, bookingId: string) {
    if (!Types.ObjectId.isValid(bookingId)) return null;
    return this.refundModel
      .findOne({ bookingType, bookingId: new Types.ObjectId(bookingId) })
      .sort({ createdAt: -1 })
      .lean()
      .exec();
  }

  private formatMoney(amount: number, currency: string): string {
    const code = (currency || PLATFORM_CURRENCY).toUpperCase();
    try {
      return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: code,
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }).format(amount);
    } catch {
      return `${code} ${amount.toFixed(2)}`;
    }
  }

  private async safeNotify(input: CreateNotificationInput): Promise<void> {
    try {
      await this.notificationsService.createForUser(input);
    } catch (err) {
      this.logger.warn(
        `Failed to create notification for user ${input.recipientId.toString()}: ${
          err instanceof Error ? err.message : 'unknown error'
        }`,
      );
    }
  }
}
