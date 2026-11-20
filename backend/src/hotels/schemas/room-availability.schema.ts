import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type RoomAvailabilityDocument =
  HydratedDocument<RoomAvailability>;

@Schema({ timestamps: true })
export class RoomAvailability {
  @Prop({
    type: Types.ObjectId,
    ref: 'Room',
    required: true,
    index: true,
  })
  roomId!: Types.ObjectId;

  @Prop({ type: Date, required: true })
  startDate!: Date;

  @Prop({ type: Date, required: true })
  endDate!: Date;

  @Prop({
    required: true,
    enum: ['Available', 'Blocked'],
  })
  status!: 'Available' | 'Blocked';
}

export const RoomAvailabilitySchema =
  SchemaFactory.createForClass(RoomAvailability);

RoomAvailabilitySchema.index({
  roomId: 1,
  startDate: 1,
  endDate: 1,
});