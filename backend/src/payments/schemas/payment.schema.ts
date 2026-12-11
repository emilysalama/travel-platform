import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { PaymentBookingType } from '../enums/payment.enums';

export type PaymentDocument = HydratedDocument<Payment>;

@Schema({ timestamps: true })
export class Payment {
  @Prop({ type: String, enum: PaymentBookingType, required: true, index: true })
  bookingType: PaymentBookingType;

  @Prop({ type: Types.ObjectId, required: true, index: true })
  bookingId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  userId: Types.ObjectId;

  @Prop({ required: true, unique: true, trim: true })
  stripePaymentIntentId: string;

  // Stored in platform currency major units (e.g., USD dollars), matching bookings (PAY-04)
  @Prop({ required: true, min: 0 })
  amount: number;

  @Prop({ required: true, default: 'EGP', uppercase: true, trim: true })
  currency: string;

  // e.g. 'requires_payment_method' | 'processing' | 'succeeded' | 'failed' | 'canceled'
  @Prop({ required: true, default: 'requires_payment_method', trim: true })
  status: string;

  createdAt: Date;
  updatedAt: Date;
}

export const PaymentSchema = SchemaFactory.createForClass(Payment);

PaymentSchema.index({ bookingType: 1, bookingId: 1 });
