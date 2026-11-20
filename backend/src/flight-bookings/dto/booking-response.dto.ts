import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { BookingStatus } from '../../common/enums';
import { CabinClass } from '../../flights/enums/cabin-class.enum';
import { PassengerType } from '../enums/passenger-type.enum';
import { RefundStatus } from '../enums/refund-status.enum';

export class PassengerSummaryDto {
  @ApiProperty({ example: 'John Doe' })
  fullName: string;

  @ApiProperty({ enum: PassengerType, example: PassengerType.ADULT })
  type: PassengerType;

  @ApiProperty({ example: 'A12345678' })
  passportNumber: string;

  @ApiProperty({ example: 1 })
  extraBags: number;

  @ApiPropertyOptional({ example: [20], type: [Number], description: 'Weights of extra bags in kg' })
  extraBaggageWeightsKg?: number[];

  @ApiProperty({ example: 50 })
  extraBaggageFee: number;

  @ApiPropertyOptional({ example: '14A' })
  seatNumber?: string;
}

export class FlightSegmentSummaryDto {
  @ApiProperty({ example: '672fd3456789abcd12345678' })
  flightId: string;

  @ApiProperty({ example: 'MS 777' })
  flightNumber: string;

  @ApiProperty({ example: 'EgyptAir' })
  airlineName: string;

  @ApiProperty({ example: 'CAI' })
  departureAirport: string;

  @ApiProperty({ example: 'LHR' })
  arrivalAirport: string;

  @ApiProperty({ example: '2026-12-01T10:00:00Z' })
  departureTime: Date;

  @ApiProperty({ example: '2026-12-01T15:30:00Z' })
  arrivalTime: Date;

  @ApiProperty({ enum: CabinClass, example: CabinClass.ECONOMY })
  cabinClass: CabinClass;

  @ApiProperty({ example: 450 })
  seatPrice: number;
}

export class BookingSummaryResponseDto {
  @ApiProperty({ type: [FlightSegmentSummaryDto] })
  segments: FlightSegmentSummaryDto[];

  @ApiProperty({ type: [PassengerSummaryDto] })
  passengers: PassengerSummaryDto[];

  @ApiProperty({ example: 2, description: 'Number of booked seats' })
  totalSeats: number;

  @ApiProperty({ example: 900, description: 'Total base passenger fare' })
  fareTotal: number;

  @ApiProperty({ example: 50, description: 'Total baggage fees' })
  baggageTotal: number;

  @ApiProperty({ example: 950, description: 'Grand total' })
  totalAmount: number;

  @ApiProperty({ example: 'USD' })
  currency: string;
}

export class CancellationQuoteResponseDto {
  @ApiProperty({ example: 'FB-98765432' })
  bookingReference: string;

  @ApiProperty({ example: 950, description: 'Total paid for booking' })
  paidAmount: number;

  @ApiProperty({ example: 14, description: 'Days remaining before flight departure' })
  daysBeforeDeparture: number;

  @ApiProperty({ example: 80, description: 'Refund percentage applicable based on airline tiers' })
  refundPercentage: number;

  @ApiProperty({ example: 760, description: 'Estimated refund amount' })
  refundAmount: number;

  @ApiProperty({ example: 'USD' })
  currency: string;
}

export class FlightBookingResponseDto {
  @ApiProperty({ example: '672fd3456789abcd12345678' })
  id: string;

  @ApiProperty({ example: 'FB-98765432' })
  bookingReference: string;

  @ApiProperty({ enum: BookingStatus, example: BookingStatus.PENDING_PAYMENT })
  status: BookingStatus;

  @ApiProperty({ example: false })
  isRoundTrip: boolean;

  @ApiProperty({ type: [FlightSegmentSummaryDto] })
  segments: FlightSegmentSummaryDto[];

  @ApiProperty({ type: [PassengerSummaryDto] })
  passengers: PassengerSummaryDto[];

  @ApiProperty({ example: 2 })
  totalSeats: number;

  @ApiProperty({ example: 900 })
  fareTotal: number;

  @ApiProperty({ example: 50 })
  baggageTotal: number;

  @ApiProperty({ example: 950 })
  totalAmount: number;

  @ApiProperty({ example: 'USD' })
  currency: string;

  @ApiProperty({ example: '2026-12-01T10:10:00Z', description: 'Hold expiration timestamp' })
  expiresAt: Date;

  @ApiPropertyOptional({ example: '2026-12-01T10:02:00Z' })
  policyAcceptedAt?: Date;

  @ApiPropertyOptional({ example: '2026-12-01T10:05:00Z' })
  paidAt?: Date;

  @ApiPropertyOptional({ example: 'pi_3MtwBwLkdIwHu7ix28a3tqPa' })
  paymentId?: string;

  @ApiPropertyOptional({ example: '/api/flight-bookings/672fd3456789abcd12345678/e-ticket' })
  eTicketUrl?: string;

  @ApiPropertyOptional({
    description: 'Cancellation information if cancelled',
    example: {
      cancelledAt: '2026-12-01T12:00:00Z',
      refundAmount: 760,
      refundPercentage: 80,
      refundStatus: RefundStatus.PENDING,
    },
  })
  cancellation?: {
    cancelledAt: Date;
    refundAmount: number;
    refundPercentage: number;
    refundStatus: RefundStatus;
    reason?: string;
  };
}
