import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsString, Matches } from 'class-validator';

const LOCAL_DATE_TIME_PATTERN = /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d$/;

export class CreateFlightDto {
  @ApiProperty({ example: 'MS 123' })
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsString()
  @Matches(/\S/, { message: 'flightNumber must not be empty' })
  flightNumber: string;

  @ApiProperty({ example: 'CAI', description: 'Departure airport IATA code.' })
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsString()
  @Matches(/^[A-Z]{3}$/, { message: 'departureAirport must be a 3-letter IATA code' })
  departureAirport: string;

  @ApiProperty({ example: 'LHR', description: 'Arrival airport IATA code.' })
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsString()
  @Matches(/^[A-Z]{3}$/, { message: 'arrivalAirport must be a 3-letter IATA code' })
  arrivalAirport: string;

  @ApiProperty({
    example: '2026-12-01T08:30',
    description: 'Local departure date/time at the departure airport, without a time-zone offset.',
  })
  @IsString()
  @Matches(LOCAL_DATE_TIME_PATTERN, {
    message: 'departureLocalDateTime must use YYYY-MM-DDTHH:mm local time',
  })
  departureLocalDateTime: string;

  @ApiProperty({
    example: '2026-12-01T13:10',
    description: 'Local arrival date/time at the arrival airport, without a time-zone offset.',
  })
  @IsString()
  @Matches(LOCAL_DATE_TIME_PATTERN, {
    message: 'arrivalLocalDateTime must use YYYY-MM-DDTHH:mm local time',
  })
  arrivalLocalDateTime: string;
}
