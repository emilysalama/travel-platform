import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type FavouriteDocument = HydratedDocument<Favourite>;

export type FavouriteItemType = 'hotel' | 'itinerary';

@Schema({ timestamps: true })
export class Favourite {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  user: Types.ObjectId;

  @Prop({ type: String, enum: ['hotel', 'itinerary'], required: true })
  itemType: FavouriteItemType;

  @Prop({ type: Types.ObjectId, required: true })
  itemId: Types.ObjectId;

  createdAt: Date;
}

export const FavouriteSchema = SchemaFactory.createForClass(Favourite);
FavouriteSchema.index({ user: 1, itemType: 1, itemId: 1 }, { unique: true });
