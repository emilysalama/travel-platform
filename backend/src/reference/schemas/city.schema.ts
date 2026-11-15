
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type CityDocument = HydratedDocument<City>;

@Schema({ timestamps: true })
export class City {
  @Prop({
    required: true,
    unique: true,
    trim: true,
    lowercase: true,
  })
  cityId: string;

  @Prop({ required: true, trim: true })
  name: string;

  @Prop({
    required: true,
    trim: true,
    uppercase: true,
    minlength: 2,
    maxlength: 2,
  })
  countryCode: string;
}

export const CitySchema = SchemaFactory.createForClass(City);
