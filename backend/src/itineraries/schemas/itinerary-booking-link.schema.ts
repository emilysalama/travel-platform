import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type ItineraryBookingLinkDocument = HydratedDocument<ItineraryBookingLink>;

export type LinkedBookingType = 'flight' | 'hotel';

@Schema({ timestamps: true })
export class ItineraryBookingLink {
  @Prop({ type: Types.ObjectId, ref: 'Itinerary', required: true, index: true })
  itinerary: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'ItineraryDay', required: true, index: true })
  day: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  user: Types.ObjectId;

  @Prop({ type: String, enum: ['flight', 'hotel'], required: true })
  bookingType: LinkedBookingType;

  @Prop({ type: Types.ObjectId, required: true })
  bookingId: Types.ObjectId;

  @Prop({ type: String, required: true, trim: true })
  reference: string;

  @Prop({ type: String, required: true, trim: true })
  title: string;

  @Prop({ type: Number, required: true, min: 0 })
  amount: number;

  @Prop({ type: String, required: true, uppercase: true, default: 'EGP' })
  currency: string;
}

export const ItineraryBookingLinkSchema =
  SchemaFactory.createForClass(ItineraryBookingLink);

ItineraryBookingLinkSchema.index(
  { itinerary: 1, bookingType: 1, bookingId: 1 },
  { unique: true },
);
