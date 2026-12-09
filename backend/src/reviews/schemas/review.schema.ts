import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type ReviewDocument = HydratedDocument<Review>;

@Schema({ timestamps: true })
export class Review {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  userId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Hotel', required: true })
  hotelId: Types.ObjectId;

  // One review per Completed reservation, whatever the number of rooms (HTL-23)
  @Prop({
    type: Types.ObjectId,
    ref: 'HotelBooking',
    required: true,
    unique: true,
  })
  bookingId: Types.ObjectId;

  @Prop({
    required: true,
    min: 1,
    max: 5,
    validate: {
      validator: Number.isInteger,
      message: 'Rating must be a whole number',
    },
  })
  rating: number;

  @Prop({ trim: true, maxlength: 1000 })
  comment?: string;

  // Hidden by an admin report resolution (GEN-10)
  @Prop({ default: false })
  hidden: boolean;

  // Optional reply from the owning hotel moderator (HTL-26)
  @Prop({
    type: {
      comment: { type: String, required: true, trim: true, maxlength: 1000 },
      repliedBy: { type: Types.ObjectId, ref: 'User', required: true },
      repliedAt: { type: Date, required: true },
    },
    _id: false,
  })
  reply?: {
    comment: string;
    repliedBy: Types.ObjectId;
    repliedAt: Date;
  };

  createdAt: Date;
  updatedAt: Date;
}

export const ReviewSchema = SchemaFactory.createForClass(Review);

// Newest-first review list per hotel (HTL-24)
ReviewSchema.index({ hotelId: 1, createdAt: -1 });
