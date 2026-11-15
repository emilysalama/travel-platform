import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { CabinClass } from '../enums/cabin-class.enum';
import { FlightStatus } from '../../common/enums';

export class CabinDetailDto {
  @ApiProperty({ enum: CabinClass, example: CabinClass.ECONOMY })
  cabinClass: CabinClass;

  @ApiProperty({ example: 450, description: 'Price per seat' })
  price: number;

  @ApiProperty({ example: 120, description: 'Total seat capacity in this cabin' })
  totalSeats: number;

  @ApiProperty({ example: 45, description: 'Available seats remaining' })
  availableSeats: number;

  @ApiProperty({ example: 1, description: 'Free baggage allowance (bag count)' })
  freeBaggageCount: number;

  @ApiProperty({ example: 23, description: 'Maximum weight per bag in kg' })
  baggageMaxWeightKg: number;
}

export class CancellationTierDto {
  @ApiProperty({ example: 7, description: 'Days before departure threshold' })
  daysBeforeDeparture: number;

  @ApiProperty({ example: 80, description: 'Refund percentage (0-100)' })
  refundPercentage: number;
}

export class FlightDetailsResponseDto {
  @ApiProperty({ example: '672fd3456789abcd12345678' })
  id: string;

  @ApiProperty({ example: 'MS 777' })
  flightNumber: string;

  @ApiProperty({ example: 'EgyptAir' })
  airlineName: string;

  @ApiPropertyOptional({ example: 'https://example.com/logo.png' })
  airlineLogo?: string;

  @ApiProperty({ example: 'CAI', description: 'Departure airport IATA code' })
  departureAirport: string;

  @ApiProperty({ example: 'Cairo International Airport' })
  departureAirportName?: string;

  @ApiProperty({ example: 'LHR', description: 'Arrival airport IATA code' })
  arrivalAirport: string;

  @ApiProperty({ example: 'London Heathrow Airport' })
  arrivalAirportName?: string;

  @ApiProperty({ example: '2026-12-01T10:00:00Z', description: 'Departure time (UTC)' })
  departureTimeUtc: Date;

  @ApiProperty({ example: '2026-12-01 12:00', description: 'Local departure time at origin airport' })
  departureTimeLocal: string;

  @ApiProperty({ example: '2026-12-01T15:30:00Z', description: 'Arrival time (UTC)' })
  arrivalTimeUtc: Date;

  @ApiProperty({ example: '2026-12-01 15:30', description: 'Local arrival time at destination airport' })
  arrivalTimeLocal: string;

  @ApiProperty({ example: '5h 30m', description: 'Flight duration' })
  duration: string;

  @ApiProperty({ enum: FlightStatus, example: FlightStatus.SCHEDULED })
  status: FlightStatus;

  @ApiProperty({ type: [CabinDetailDto] })
  cabins: CabinDetailDto[];

  @ApiProperty({ example: 50, description: 'Price per extra bag' })
  extraBagPrice: number;

  @ApiProperty({ example: 2, description: 'Maximum extra bags allowed per passenger' })
  maxExtraBagsPerPassenger: number;

  @ApiProperty({ type: [CancellationTierDto] })
  cancellationPolicy: CancellationTierDto[];
}


export class RoundTripSearchResponseDto {
  @ApiProperty({ description: 'Paginated outbound flights' })
  outbound: any;

  @ApiProperty({ description: 'Paginated return flights' })
  returnFlights: any;
}
