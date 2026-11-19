import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { PassengerType } from '../enums/passenger-type.enum';

@Schema({ _id: false })
export class Passenger {
  @Prop({ required: true, trim: true })
  fullName: string;

  @Prop({ required: true, type: Date })
  dateOfBirth: Date;

  @Prop({ required: true, trim: true, uppercase: true })
  passportNumber: string;

  @Prop({ type: String, enum: PassengerType, required: true })
  type: PassengerType;

  @Prop({ default: 0, min: 0 })
  extraBags: number;

  @Prop({ type: [Number], default: [] })
  extraBaggageWeightsKg: number[];

  @Prop({ default: 0, min: 0 })
  extraBaggageFee: number;

  @Prop({ trim: true })
  seatNumber?: string;
}

export const PassengerSchema = SchemaFactory.createForClass(Passenger);
