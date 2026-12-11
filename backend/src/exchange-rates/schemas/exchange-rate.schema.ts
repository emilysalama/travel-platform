import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

/**
 * ITN-18: the latest exchange rates for one base currency, cached in the
 * database. Fetched at most once per day; reused when the API is unavailable.
 * 1 base = rates[code] code.
 */
@Schema({ timestamps: true, collection: 'exchangerates' })
export class ExchangeRate {
  @Prop({ required: true, unique: true, uppercase: true, trim: true, minlength: 3, maxlength: 3 })
  base!: string;

  // Rate date reported by the provider (shown to the user).
  @Prop({ required: true })
  date!: string;

  @Prop({ type: Map, of: Number, required: true })
  rates!: Map<string, number>;

  // When this copy was fetched from the provider.
  @Prop({ type: Date, required: true })
  fetchedAt!: Date;
}

export type ExchangeRateDocument = HydratedDocument<ExchangeRate>;
export const ExchangeRateSchema = SchemaFactory.createForClass(ExchangeRate);
