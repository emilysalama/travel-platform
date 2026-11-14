import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import {
  PaymentBookingType,
  RefundReason,
  RefundStatus,
} from '../enums/payment.enums';

export type RefundDocument = HydratedDocument<Refund>;

@Schema({ timestamps: true })
export class Refund {
  @Prop({ type: String, enum: PaymentBookingType, required: true, index: true })
  bookingType: PaymentBookingType;

  @Prop({ type: Types.ObjectId, required: true, index: true })
  bookingId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Payment', required: true })
  paymentId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  userId: Types.ObjectId;

  @Prop({ trim: true, sparse: true })
  stripeRefundId?: string;

  @Prop({ required: true, min: 0 })
  amount: number;

  @Prop({ required: true, default: 'USD', uppercase: true, trim: true })
  currency: string;

  @Prop({
    type: String,
    enum: RefundStatus,
    required: true,
    default: RefundStatus.PENDING,
  })
  status: RefundStatus;

  @Prop({ type: String, enum: RefundReason, required: true })
  reason: RefundReason;

  @Prop({ trim: true })
  failureReason?: string;

  createdAt: Date;
  updatedAt: Date;
}

export const RefundSchema = SchemaFactory.createForClass(Refund);

RefundSchema.index({ bookingType: 1, bookingId: 1 });
