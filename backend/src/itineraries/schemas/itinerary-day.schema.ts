import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { CITY_MAX } from '../itinerary.constants';

@Schema({ timestamps: true })
export class ItineraryDay {
  @Prop({ type: Types.ObjectId, ref: 'Itinerary', required: true, index: true })
  itinerary!: Types.ObjectId;

  // 1..n, contiguous. No unique index: bulk renumbering would collide temporarily.
  @Prop({ required: true, min: 1 })
  order!: number;

  @Prop({ required: true, trim: true, maxlength: CITY_MAX })
  city!: string;
}

export type ItineraryDayDocument = HydratedDocument<ItineraryDay>;
export const ItineraryDaySchema = SchemaFactory.createForClass(ItineraryDay);
ItineraryDaySchema.index({ itinerary: 1, order: 1 });