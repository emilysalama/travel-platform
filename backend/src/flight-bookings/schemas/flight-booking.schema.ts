import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { BookingStatus } from '../../common/enums';
import { Passenger, PassengerSchema } from './passenger.schema';
import { FlightSegment, FlightSegmentSchema } from './flight-segment.schema';
import { RefundStatus } from '../enums/refund-status.enum';

export type FlightBookingDocument = HydratedDocument<FlightBooking>;

@Schema({ _id: false })
export class CancellationRecord {
  @Prop({ type: Date, required: true })
  cancelledAt: Date;

  @Prop({ required: true, min: 0 })
  refundAmount: number;

  @Prop({ required: true, min: 0, max: 100 })
  refundPercentage: number;

  @Prop({ type: String, enum: RefundStatus, default: RefundStatus.PENDING })
  refundStatus: RefundStatus;

  @Prop({ trim: true })
  reason?: string;
}
export const CancellationRecordSchema = SchemaFactory.createForClass(CancellationRecord);

@Schema({ timestamps: true })
export class FlightBooking {
  @Prop({ required: true, unique: true, uppercase: true, trim: true, index: true })
  bookingReference: string;

  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  user: Types.ObjectId;

  @Prop({
    type: String,
    enum: BookingStatus,
    default: BookingStatus.PENDING_PAYMENT,
    index: true,
  })
  status: BookingStatus;

  @Prop({ default: false })
  isRoundTrip: boolean;

  @Prop({ type: [FlightSegmentSchema], required: true })
  segments: FlightSegment[];

  @Prop({ type: [PassengerSchema], required: true })
  passengers: Passenger[];

  @Prop({ required: true, min: 1 })
  totalSeats: number;

  @Prop({ required: true, min: 0 })
  fareTotal: number;

  @Prop({ default: 0, min: 0 })
  baggageTotal: number;

  @Prop({ required: true, min: 0 })
  totalAmount: number;

  @Prop({ required: true, default: 'USD', uppercase: true, trim: true })
  currency: string;

  // 10-minute hold expiry for Pending Payment status (FLT-22)
  @Prop({ type: Date, required: true, index: true })
  expiresAt: Date;

  // Policy acceptance timestamp required before payment (PAY-02)
  @Prop({ type: Date })
  policyAcceptedAt?: Date;

  @Prop({ type: CancellationRecordSchema })
  cancellation?: CancellationRecord;

  // Stripe PaymentIntent ID (PAY-01)
  @Prop({ trim: true })
  paymentId?: string;

  @Prop({ type: Date })
  paidAt?: Date;

  // Downloadable e-ticket PDF identifier / path (FLT-23)
  @Prop({ trim: true })
  eTicketUrl?: string;
}

export const FlightBookingSchema = SchemaFactory.createForClass(FlightBooking);

// Compound index for user query performance (Upcoming, Past, Cancelled)
FlightBookingSchema.index({ user: 1, status: 1, createdAt: -1 });
