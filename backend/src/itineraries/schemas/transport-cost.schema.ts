import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { CITY_MAX, TRANSPORT_MODE_MAX } from '../itinerary.constants';

@Schema({ timestamps: true })
export class TransportCost {
  @Prop({ type: Types.ObjectId, ref: 'Itinerary', required: true, index: true })
  itinerary!: Types.ObjectId;

  // ITN-16: the travel day this cost belongs to.
  @Prop({ type: Types.ObjectId, ref: 'ItineraryDay', index: true })
  day?: Types.ObjectId;

  @Prop({ required: true, trim: true, maxlength: CITY_MAX })
  fromCity!: string;

  @Prop({ required: true, trim: true, maxlength: CITY_MAX })
  toCity!: string;

  @Prop({ trim: true, maxlength: TRANSPORT_MODE_MAX })
  mode?: string;

  @Prop({ required: true, min: 0 })
  amount!: number;

  @Prop({ required: true, uppercase: true, trim: true, minlength: 3, maxlength: 3 })
  currency!: string;
}

export type TransportCostDocument = HydratedDocument<TransportCost>;
export const TransportCostSchema = SchemaFactory.createForClass(TransportCost);