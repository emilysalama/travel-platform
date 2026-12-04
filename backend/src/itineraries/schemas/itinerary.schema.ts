import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { ITINERARY_COUNTRY_MAX, ITINERARY_TITLE_MAX } from '../itinerary.constants';

// Snapshot so attribution survives deletion of the original (ITN-21)
@Schema({ _id: false })
export class ClonedFrom {
  @Prop({ type: Types.ObjectId, required: true }) itineraryId!: Types.ObjectId;
  @Prop({ type: Types.ObjectId, required: true }) ownerId!: Types.ObjectId;
  @Prop({ required: true }) ownerName!: string;
  @Prop({ required: true }) title!: string;
}
export const ClonedFromSchema = SchemaFactory.createForClass(ClonedFrom);

@Schema({ timestamps: true })
export class Itinerary {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  owner!: Types.ObjectId;

  @Prop({ required: true, trim: true, maxlength: ITINERARY_TITLE_MAX })
  title!: string;

  /** One or more countries (ITN-01). The DTOs require at least one on create. */
  @Prop({
    type: [{ type: String, trim: true, maxlength: ITINERARY_COUNTRY_MAX }],
    default: undefined,
    index: true,
  })
  countries?: string[];

  /**
   * Legacy single country from before ITN-01. Only read as a fallback
   * (see utils/itinerary-view.ts) and removed the next time the itinerary is saved.
   */
  @Prop({ trim: true, maxlength: ITINERARY_COUNTRY_MAX })
  country?: string;

  @Prop({ type: Date, required: true })
  startDate!: Date;

  @Prop({ default: false, index: true })
  isPublic!: boolean;

  @Prop({ type: ClonedFromSchema, default: null })
  clonedFrom!: ClonedFrom | null;

  @Prop({ type: Boolean, default: false, index: true })
  isHidden!: boolean;

  @Prop({ type: Types.ObjectId, ref: 'User' })
  hiddenBy?: Types.ObjectId;

  @Prop({ type: Date })
  hiddenAt?: Date;
}

export type ItineraryDocument = HydratedDocument<Itinerary>;
export const ItinerarySchema = SchemaFactory.createForClass(Itinerary);