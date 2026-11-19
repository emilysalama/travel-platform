import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { BookingStatus } from '../../common/enums';

export type HotelBookingDocument = HydratedDocument<HotelBooking>;

/**
 * One room inside a reservation. Name, type, occupancy and price are copied from the
 * room at booking time, so later room edits never change an existing
 * reservation (HTL-05, HTL-16).
 */
@Schema({ _id: false })
export class BookedRoom {
  @Prop({ type: Types.ObjectId, ref: 'Room', required: true })
  roomId: Types.ObjectId;

  // Room number/name, shown in reservation details (HTL-20, HTL-22)
  @Prop({ required: true, trim: true })
  name: string;

  @Prop({ required: true, trim: true })
  type: string;

  @Prop({ required: true, min: 1 })
  maxOccupancy: number;

  @Prop({ required: true, min: 0 })
  pricePerNight: number;

  // Guests assigned to this room (HTL-16)
  @Prop({ required: true, min: 0 })
  adults: number;

  // Ages 0-17
  @Prop({ type: [{ type: Number, min: 0, max: 17 }], default: [] })
  children: number[];
}
export const BookedRoomSchema = SchemaFactory.createForClass(BookedRoom);

@Schema({ timestamps: true })
export class HotelBooking {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  userId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Hotel', required: true, index: true })
  hotelId: Types.ObjectId;

  @Prop({
    type: [BookedRoomSchema],
    required: true,
    validate: {
      validator: (rooms: unknown[]) =>
        Array.isArray(rooms) && rooms.length >= 1,
      message: 'A reservation needs at least one room',
    },
  })
  rooms: BookedRoom[];

  // Date-only values stored as UTC midnight. Stay is [checkIn, checkOut).
  @Prop({ type: Date, required: true })
  checkIn: Date;

  @Prop({ type: Date, required: true })
  checkOut: Date;

  @Prop({ required: true, min: 1 })
  nights: number;

  // Sum over rooms of nights x pricePerNight, in the platform currency (PAY-04)
  @Prop({ required: true, min: 0 })
  totalPrice: number;

  @Prop({
    type: String,
    enum: BookingStatus,
    default: BookingStatus.PENDING_PAYMENT,
    index: true,
  })
  status: BookingStatus;

  // Set while Pending Payment; the hold is released when it passes (HTL-18)
  @Prop({ type: Date })
  holdExpiresAt?: Date;

  // Unique booking reference, generated when the reservation is confirmed (HTL-17)
  @Prop({ unique: true, sparse: true })
  reference?: string;

  // Stored with a timestamp once the user accepts the hotel policies (PAY-02)
  @Prop({ type: Date })
  policiesAcceptedAt?: Date;

  @Prop({ type: Date })
  cancelledAt?: Date;

  @Prop({ type: Date })
  confirmedAt?: Date;
  
  @Prop({ type: Number, min: 0 })
  refundAmount?: number;

  @Prop({ type: Number, min: 0, max: 100 })
  refundPercentage?: number;

  createdAt: Date;
  updatedAt: Date;
}

export const HotelBookingSchema = SchemaFactory.createForClass(HotelBooking);

// Overlap lookups per room and date range (HTL-11, HTL-18)
HotelBookingSchema.index({
  'rooms.roomId': 1,
  checkIn: 1,
  checkOut: 1,
  status: 1,
});
// "My reservations" grouped by status (HTL-20)
HotelBookingSchema.index({ userId: 1, status: 1, checkIn: -1 });
