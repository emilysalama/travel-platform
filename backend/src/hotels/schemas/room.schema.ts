import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type RoomDocument = HydratedDocument<Room>;

@Schema({ timestamps: true })
export class Room {
  @Prop({
    type: Types.ObjectId,
    ref: 'Hotel',
    required: true,
    index: true,
  })
  hotelId!: Types.ObjectId;

  @Prop({ required: true, trim: true })
  name!: string;

  @Prop({ required: true, trim: true })
  type!: string;

  @Prop({ required: true, min: 1 })
  numberOfBeds!: number;

  @Prop({ required: true, min: 1 })
  maxOccupancy!: number;

  @Prop({ required: true, min: 0.01 })
  pricePerNight!: number;

  @Prop({ default: true })
  isActive!: boolean;
}

export const RoomSchema = SchemaFactory.createForClass(Room);

RoomSchema.index(
  { hotelId: 1, name: 1 },
  { unique: true },
);