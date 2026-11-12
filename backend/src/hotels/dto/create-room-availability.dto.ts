import {
  IsDateString,
  IsEnum,
  IsNotEmpty,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export enum RoomAvailabilityStatus {
  AVAILABLE = 'Available',
  BLOCKED = 'Blocked',
}

export class CreateRoomAvailabilityDto {
  @ApiProperty({
    example: '2026-12-01',
    description: 'First date in the availability range',
  })
  @IsNotEmpty()
  @IsDateString()
  startDate!: string;

  @ApiProperty({
    example: '2026-12-10',
    description: 'End of the availability range (exclusive)',
  })
  @IsNotEmpty()
  @IsDateString()
  endDate!: string;

  @ApiProperty({
    enum: RoomAvailabilityStatus,
    example: RoomAvailabilityStatus.AVAILABLE,
  })
  @IsEnum(RoomAvailabilityStatus)
  status!: RoomAvailabilityStatus;
}