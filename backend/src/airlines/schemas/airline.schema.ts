
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import {
  CancellationTier,
  CancellationTierSchema,
} from '../../flights/schemas/flight.schema';

export type AirlineDocument = HydratedDocument<Airline>;

@Schema({ timestamps: true })
export class Airline {
  @Prop({ required: true, trim: true })
  name!: string;

  @Prop({ required: true, unique: true, trim: true, uppercase: true })
  code!: string;

  // Populated by the shared GEN-08 upload flow when that module is available.
  @Prop({ trim: true })
  logo?: string;

  // ACC-15: Admin-controlled airline activation status.
  @Prop({ type: Boolean, default: true })
  isActive!: boolean;

  // FLT-08: airline-wide extra-baggage rule, copied to its Scheduled flights.
  @Prop({ min: 0, default: 0 })
  extraBagPrice!: number;

  @Prop({ min: 0, default: 0 })
  maxExtraBagsPerPassenger!: number;

  // FLT-09: airline-wide cancellation tiers, copied to its Scheduled flights.
  @Prop({ type: [CancellationTierSchema], default: [] })
  cancellationPolicy!: CancellationTier[];
}

export const AirlineSchema = SchemaFactory.createForClass(Airline);
