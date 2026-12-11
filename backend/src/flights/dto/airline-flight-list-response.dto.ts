import { ApiProperty } from '@nestjs/swagger';
import { FlightStatus } from '../../common/enums';
import { CabinClass } from '../enums/cabin-class.enum';

export class AirlineFlightCabinSeatsDto {
  @ApiProperty({ enum: CabinClass, example: CabinClass.ECONOMY })
  cabinClass: CabinClass;

  @ApiProperty({ example: 120 })
  totalSeats: number;

  @ApiProperty({ example: 45 })
  availableSeats: number;
}

/**
 * One flight of the moderator's airline. Like GET /api/flights/:id, the airports are resolved on the
 * server: their names and the local times (in each airport's IANA time zone) are included (GEN-06).
 */
export class AirlineFlightListItemDto {
  @ApiProperty({ example: '672fd3456789abcd12345678' })
  id: string;

  @ApiProperty({ example: 'MS 777' })
  flightNumber: string;

  @ApiProperty({ example: 'CAI', description: 'Departure airport IATA code' })
  departureAirport: string;

  @ApiProperty({ example: 'Cairo International Airport' })
  departureAirportName: string;

  @ApiProperty({ example: 'LHR', description: 'Arrival airport IATA code' })
  arrivalAirport: string;

  @ApiProperty({ example: 'London Heathrow Airport' })
  arrivalAirportName: string;

  @ApiProperty({
    example: '2026-12-01T10:00:00.000Z',
    description: 'Departure time (UTC)',
  })
  departureTimeUtc: Date;

  @ApiProperty({
    example: '2026-12-01 12:00',
    description: 'Local departure time at the departure airport',
  })
  departureTimeLocal: string;

  @ApiProperty({
    example: '2026-12-01T15:30:00.000Z',
    description: 'Arrival time (UTC)',
  })
  arrivalTimeUtc: Date;

  @ApiProperty({
    example: '2026-12-01 15:30',
    description: 'Local arrival time at the arrival airport',
  })
  arrivalTimeLocal: string;

  @ApiProperty({ example: '5h 30m' })
  duration: string;

  @ApiProperty({
    enum: FlightStatus,
    enumName: 'FlightStatus',
    example: FlightStatus.SCHEDULED,
  })
  status: FlightStatus;

  @ApiProperty({ type: [AirlineFlightCabinSeatsDto] })
  cabins: AirlineFlightCabinSeatsDto[];
}

export class PageMetaDto {
  @ApiProperty({ example: 1 })
  page: number;

  @ApiProperty({ example: 10 })
  limit: number;

  @ApiProperty({ example: 32 })
  total: number;

  @ApiProperty({ example: 4 })
  totalPages: number;
}

export class AirlineFlightListResponseDto {
  @ApiProperty({ type: [AirlineFlightListItemDto] })
  data: AirlineFlightListItemDto[];

  @ApiProperty({ type: PageMetaDto })
  meta: PageMetaDto;
}
