
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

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
}

export const AirlineSchema = SchemaFactory.createForClass(Airline);
