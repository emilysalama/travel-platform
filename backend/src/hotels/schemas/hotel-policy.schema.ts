import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type HotelPolicyDocument = HydratedDocument<HotelPolicy>;

@Schema({ _id: false })
export class CancellationTier {
  @Prop({
    required: true,
    type: Number,
    min: 0,
    validate: {
      validator: Number.isInteger,
      message: 'daysBefore must be a whole number',
    },
  })
  daysBefore!: number;

  @Prop({
    required: true,
    type: Number,
    min: 0,
    max: 100,
  })
  refundPercentage!: number;
}

export const CancellationTierSchema =
  SchemaFactory.createForClass(CancellationTier);

@Schema({ timestamps: true })
export class HotelPolicy {
  @Prop({
    type: Types.ObjectId,
    ref: 'Hotel',
    required: true,
    unique: true,
  })
  hotelId!: Types.ObjectId;

  @Prop({
    required: true,
    match: /^([01]\d|2[0-3]):[0-5]\d$/,
  })
  checkInTime!: string;

  @Prop({
    required: true,
    match: /^([01]\d|2[0-3]):[0-5]\d$/,
  })
  checkOutTime!: string;

  @Prop({
    type: [CancellationTierSchema],
    default: [],
  })
  cancellationTiers!: CancellationTier[];
}

export const HotelPolicySchema =
  SchemaFactory.createForClass(HotelPolicy);