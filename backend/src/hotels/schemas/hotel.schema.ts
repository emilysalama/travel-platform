
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type HotelDocument = HydratedDocument<Hotel>;

@Schema({ timestamps: true })
export class Hotel {
  @Prop({ required: true, trim: true })
  name!: string;

  @Prop({ required: true, trim: true })
  address!: string;

  @Prop({ required: true, trim: true })
  city!: string;

  @Prop({ required: true, trim: true })
  country!: string;

  // GEN-12: official reference IDs of the city and country above.
  @Prop({ trim: true, lowercase: true, index: true })
  cityId?: string;

  @Prop({ trim: true, uppercase: true })
  countryCode?: string;

  @Prop({ default: '' })
  description!: string;

  @Prop({ type: [String], default: [] })
  photos!: string[];

  @Prop({ required: true, min: 1, max: 5 })
  starClass!: number;

  @Prop({ type: [String], default: [] })
  amenities!: string[];

  @Prop({ default: true })
  isActive!: boolean;
}

export const HotelSchema = SchemaFactory.createForClass(Hotel);
