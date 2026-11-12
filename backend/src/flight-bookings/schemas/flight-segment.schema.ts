import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Types } from 'mongoose';
import { CabinClass } from '../../flights/enums/cabin-class.enum';

@Schema({ _id: false })
export class FlightSegment {
  @Prop({ type: Types.ObjectId, required: true })
  flightId: Types.ObjectId;

  @Prop({ required: true, trim: true })
  flightNumber: string;

  @Prop({ type: Types.ObjectId, required: true })
  airlineId: Types.ObjectId;

  @Prop({ required: true, trim: true })
  airlineName: string;

  @Prop({ required: true, uppercase: true, trim: true })
  departureAirport: string;

  @Prop({ required: true, uppercase: true, trim: true })
  arrivalAirport: string;

  @Prop({ required: true, type: Date })
  departureTime: Date;

  @Prop({ required: true, type: Date })
  arrivalTime: Date;

  @Prop({ type: String, enum: CabinClass, required: true })
  cabinClass: CabinClass;

  @Prop({ required: true, min: 0 })
  seatPrice: number;

  @Prop({ required: true, min: 1 })
  seatCount: number;
}

export const FlightSegmentSchema = SchemaFactory.createForClass(FlightSegment);
