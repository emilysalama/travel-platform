
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type AttractionDocument = HydratedDocument<Attraction>;

@Schema({ timestamps: true })
export class Attraction {
  @Prop({
    required: true,
    unique: true,
    trim: true,
    lowercase: true,
  })
  attractionId: string;

  @Prop({ required: true, trim: true })
  name: string;

  @Prop({
    required: true,
    trim: true,
    lowercase: true,
  })
  cityId: string;
}

export const AttractionSchema = SchemaFactory.createForClass(Attraction);
