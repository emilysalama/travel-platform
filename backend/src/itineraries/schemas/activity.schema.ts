import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import {
  ACTIVITY_DESCRIPTION_MAX,
  ACTIVITY_TITLE_MAX,
  TIME_REGEX,
} from '../itinerary.constants';

@Schema({ timestamps: true })
export class Activity {
  @Prop({ type: Types.ObjectId, ref: 'Itinerary', required: true, index: true })
  itinerary!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'ItineraryDay', required: true, index: true })
  day!: Types.ObjectId;

  @Prop({ required: true, trim: true, maxlength: ACTIVITY_TITLE_MAX })
  title!: string;

  @Prop({ trim: true, maxlength: ACTIVITY_DESCRIPTION_MAX })
  description?: string;

  @Prop({ match: TIME_REGEX })
  startTime?: string;

  @Prop({ match: TIME_REGEX })
  endTime?: string;

  @Prop({ required: true, min: 1 })
  order!: number;

  @Prop({ type: [String], default: [] })
  images!: string[];

  // ITN-10: optional cost, counted under Activities in the budget (ITN-14).
  @Prop({ min: 0 })
  cost?: number;

  @Prop({ uppercase: true, trim: true, minlength: 3, maxlength: 3 })
  currency?: string;
}

export type ActivityDocument = HydratedDocument<Activity>;
export const ActivitySchema = SchemaFactory.createForClass(Activity);