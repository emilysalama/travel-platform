import { ApiProperty } from '@nestjs/swagger';
import { BookingStatus } from '../../common/enums';

export class FlightBookingPassengerItemDto {
  @ApiProperty({ example: 'Amina Hassan' })
  name: string;

  @ApiProperty({ example: '12A', nullable: true })
  seatNumber: string | null;
}

export class AirlineFlightBookingItemDto {
  @ApiProperty({ example: 'FB-8K9M2P' })
  bookingReference: string;

  @ApiProperty({ enum: ['Economy', 'Premium Economy', 'Business', 'First'] })
  cabinClass: string;

  @ApiProperty({ example: 2 })
  seats: number;

  @ApiProperty({ type: [FlightBookingPassengerItemDto] })
  passengers: FlightBookingPassengerItemDto[];

  @ApiProperty({ enum: BookingStatus, enumName: 'BookingStatus' })
  status: BookingStatus;
}

export class RemainingCabinSeatsDto {
  @ApiProperty({ enum: ['Economy', 'Premium Economy', 'Business', 'First'] })
  cabinClass: string;

  @ApiProperty({ example: 42 })
  seatsRemaining: number;
}

export class FlightBookingsListResponseDto {
  @ApiProperty({ type: [AirlineFlightBookingItemDto] })
  data: AirlineFlightBookingItemDto[];

  @ApiProperty({
    example: { page: 1, limit: 10, total: 32, totalPages: 4 },
  })
  meta: { page: number; limit: number; total: number; totalPages: number };

  @ApiProperty({ type: [RemainingCabinSeatsDto] })
  remainingSeats: RemainingCabinSeatsDto[];
}
