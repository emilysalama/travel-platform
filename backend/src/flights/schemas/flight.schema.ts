import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { CabinClass } from '../enums/cabin-class.enum';
import { FlightStatus } from '../../common/enums';

export type FlightDocument = HydratedDocument<Flight>;

const EXTRA_BAG_POLICY_ERROR =
  'Extra-bag price must be nonnegative and greater than zero when extra bags are allowed';

function isValidExtraBagPolicy(price: unknown, maxBags: unknown): boolean {
  return (
    typeof price === 'number' &&
    Number.isFinite(price) &&
    price >= 0 &&
    typeof maxBags === 'number' &&
    Number.isInteger(maxBags) &&
    maxBags >= 0 &&
    (maxBags === 0 || price > 0)
  );
}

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

  @Prop({
    required: true,
    min: 0,
    default: 0,
    validate: {
      validator: (count: number) => Number.isInteger(count) && count >= 0,
      message: 'Maximum extra bags must be a nonnegative whole number',
    },
  })
  maxExtraBagsPerPassenger: number;

  @Prop({ type: [CancellationTierSchema], default: [] })
  cancellationPolicy: CancellationTier[];
}

export const FlightSchema = SchemaFactory.createForClass(Flight);

FlightSchema.pre('validate', function () {
  if (
    !isValidExtraBagPolicy(this.extraBagPrice, this.maxExtraBagsPerPassenger)
  ) {
    this.invalidate('extraBagPrice', EXTRA_BAG_POLICY_ERROR);
  }
});

// Query validators do not reliably provide sibling field values to custom
// path validators. Check the effective pair explicitly in update middleware.
FlightSchema.pre('findOneAndUpdate', async function () {
  type ExtraBagUpdate = {
    $set?: Record<string, unknown>;
    extraBagPrice?: unknown;
    maxExtraBagsPerPassenger?: unknown;
  };
  const update = this.getUpdate() as ExtraBagUpdate | ExtraBagUpdate[] | null;
  if (!update || Array.isArray(update)) return;

  const set: Record<string, unknown> = { ...update, ...(update.$set ?? {}) };
  const hasPrice = 'extraBagPrice' in set;
  const hasMaxBags = 'maxExtraBagsPerPassenger' in set;
  if (!hasPrice && !hasMaxBags) return;

  type ExtraBagPolicy = {
    extraBagPrice?: number;
    maxExtraBagsPerPassenger?: number;
  };
  let current: ExtraBagPolicy | null = null;
  if (!hasPrice || !hasMaxBags) {
    current = (await this.model
      .findOne(this.getFilter())
      .select('extraBagPrice maxExtraBagsPerPassenger')
      .lean()
      .exec()) as unknown as ExtraBagPolicy | null;
  }

  const price = hasPrice ? set['extraBagPrice'] : (current?.extraBagPrice ?? 0);
  const maxBags = hasMaxBags
    ? set['maxExtraBagsPerPassenger']
    : (current?.maxExtraBagsPerPassenger ?? 0);

  if (!isValidExtraBagPolicy(price, maxBags)) {
    throw new Error(EXTRA_BAG_POLICY_ERROR);
  }
});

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
