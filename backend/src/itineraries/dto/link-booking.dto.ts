import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsMongoId, IsNotEmpty } from 'class-validator';
import type { LinkedBookingType } from '../schemas/itinerary-booking-link.schema';

export class LinkBookingDto {
  @ApiProperty({ description: 'ItineraryDay ObjectId to attach the booking to' })
  @IsNotEmpty()
  @IsMongoId()
  dayId: string;

  @ApiProperty({ enum: ['flight', 'hotel'], example: 'flight' })
  @IsIn(['flight', 'hotel'])
  bookingType: LinkedBookingType;

  @ApiProperty({ description: 'Confirmed FlightBooking or HotelBooking ObjectId' })
  @IsNotEmpty()
  @IsMongoId()
  bookingId: string;
}
