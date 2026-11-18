
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { CabinClass } from '../enums/cabin-class.enum';
import { FlightStatus } from '../../common/enums';

export type FlightDocument = HydratedDocument<Flight>;

@Schema({ _id: false })
export class CabinInventory {
  @Prop({ type: String, enum: CabinClass, required: true })
  cabinClass: CabinClass;

  @Prop({ required: true, min: 0 })
  price: number;

  @Prop({ required: true, min: 0 })
  totalSeats: number;

  @Prop({ required: true, min: 0 })
  availableSeats: number;

  @Prop({ required: true, min: 0, default: 0 })
  freeBaggageCount: number;

  @Prop({ required: true, min: 0, default: 0 })
  baggageMaxWeightKg: number;
}

export const CabinInventorySchema =
  SchemaFactory.createForClass(CabinInventory);

CabinInventorySchema.path('availableSeats').validate(
  function (availableSeats: number) {
    return availableSeats <= this.totalSeats;
  },
  'Available seats cannot exceed total seats',
);

@Schema({ _id: false })
export class CancellationTier {
  @Prop({
    required: true,
    min: 0,
    validate: {
      validator: (days: number) => Number.isInteger(days) && days >= 0,
      message: 'daysBeforeDeparture must be a nonnegative whole number',
    },
  })
  daysBeforeDeparture: number;

  @Prop({ required: true, min: 0, max: 100 })
  refundPercentage: number;
}

export const CancellationTierSchema =
  SchemaFactory.createForClass(CancellationTier);

@Schema({ timestamps: true })
export class Flight {
  @Prop({
    required: true,
    trim: true,
    uppercase: true,
    index: true,
  })
  flightNumber: string;

  @Prop({
    type: Types.ObjectId,
    ref: 'Airline',
    required: true,
    index: true,
  })
  airlineId: Types.ObjectId;

  @Prop({ required: true, trim: true })
  airlineName: string;

  @Prop({ trim: true })
  airlineLogo?: string;

  @Prop({
    required: true,
    uppercase: true,
    trim: true,
    minlength: 3,
    maxlength: 3,
    index: true,
  })
  departureAirport: string;

  @Prop({
    required: true,
    uppercase: true,
    trim: true,
    minlength: 3,
    maxlength: 3,
    index: true,
  })
  arrivalAirport: string;

  @Prop({ type: Date, required: true, index: true })
  departureTimeUtc: Date;

  // Departure calendar day in the origin airport's local time zone (FLT-03).
  @Prop({ required: true, match: /^\d{4}-\d{2}-\d{2}$/ })
  departureLocalDate: string;

  @Prop({ type: Date, required: true })
  arrivalTimeUtc: Date;

  @Prop({
    type: String,
    enum: FlightStatus,
    default: FlightStatus.SCHEDULED,
    required: true,
    index: true,
  })
  status: FlightStatus;

  @Prop({ type: [CabinInventorySchema], required: true, default: [] })
  cabins: CabinInventory[];

  @Prop({ required: true, min: 0, default: 0 })
  extraBagPrice: number;

  @Prop({ required: true, min: 0, default: 0 })
  maxExtraBagsPerPassenger: number;

  @Prop({ type: [CancellationTierSchema], default: [] })
  cancellationPolicy: CancellationTier[];
}

export const FlightSchema = SchemaFactory.createForClass(Flight);

FlightSchema.index({
  departureAirport: 1,
  arrivalAirport: 1,
  departureTimeUtc: 1,
  status: 1,
});

FlightSchema.index(
  { airlineId: 1, flightNumber: 1, departureLocalDate: 1 },
  {
    unique: true,
    name: 'unique_airline_flight_number_local_date',
    partialFilterExpression: { departureLocalDate: { $type: 'string' } },
  },
);

FlightSchema.pre('validate', function () {
  if (
    this.departureAirport &&
    this.arrivalAirport &&
    this.departureAirport === this.arrivalAirport
  ) {
    this.invalidate(
      'arrivalAirport',
      'Departure and arrival airports must be different',
    );
  }

  if (
    this.departureTimeUtc &&
    this.arrivalTimeUtc &&
    this.arrivalTimeUtc <= this.departureTimeUtc
  ) {
    this.invalidate(
      'arrivalTimeUtc',
      'Arrival time must be after departure time',
    );
  }

  const cabinClasses = this.cabins.map((cabin) => cabin.cabinClass);

  if (new Set(cabinClasses).size !== cabinClasses.length) {
    this.invalidate(
      'cabins',
      'A flight cannot have duplicate cabin classes',
    );
  }
});
