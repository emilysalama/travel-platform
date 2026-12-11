import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { CITY_MAX, DAY_NOTES_MAX } from '../itinerary.constants';

@Schema({ timestamps: true })
export class ItineraryDay {
  @Prop({ type: Types.ObjectId, ref: 'Itinerary', required: true, index: true })
  itinerary!: Types.ObjectId;

  // 1..n, contiguous. No unique index: bulk renumbering would collide temporarily.
  @Prop({ required: true, min: 1 })
  order!: number;

  @Prop({ required: true, trim: true, maxlength: CITY_MAX })
  city!: string;

  // GEN-12: official reference ID of the city above.
  @Prop({ trim: true, lowercase: true })
  cityId?: string;

  // ITN-05: free-text notes for the day.
  @Prop({ trim: true, maxlength: DAY_NOTES_MAX })
  notes?: string;
}

export type ItineraryDayDocument = HydratedDocument<ItineraryDay>;
export const ItineraryDaySchema = SchemaFactory.createForClass(ItineraryDay);
ItineraryDaySchema.index({ itinerary: 1, order: 1 });