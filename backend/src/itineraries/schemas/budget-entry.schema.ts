
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import {
  BUDGET_DESCRIPTION_MAX,
  BudgetCategory,
} from '../itinerary.constants';

@Schema({ timestamps: true })
export class BudgetEntry {
  @Prop({
    type: Types.ObjectId,
    ref: 'Itinerary',
    required: true,
    index: true,
  })
  itinerary!: Types.ObjectId;

  @Prop({
    type: Types.ObjectId,
    ref: 'ItineraryDay',
    required: true,
    index: true,
  })
  day!: Types.ObjectId;

  @Prop({
    type: String,
    required: true,
    enum: Object.values(BudgetCategory),
  })
  category!: BudgetCategory;

  @Prop({
    trim: true,
    maxlength: BUDGET_DESCRIPTION_MAX,
  })
  description?: string;

  // Stored in the currency the user entered; converted only in the summary
  @Prop({
    required: true,
    min: 0,
  })
  amount!: number;

  @Prop({
    required: true,
    uppercase: true,
    trim: true,
    minlength: 3,
    maxlength: 3,
  })
  currency!: string;
}

export type BudgetEntryDocument = HydratedDocument<BudgetEntry>;

export const BudgetEntrySchema = SchemaFactory.createForClass(BudgetEntry);
