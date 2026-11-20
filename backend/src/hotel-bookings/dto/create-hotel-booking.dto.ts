import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsInt,
  IsMongoId,
  Matches,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/** One room in the reservation, with the guests assigned to it. */
export class RoomSelectionDto {
  @ApiProperty({ description: 'Id of the room to book' })
  @IsMongoId()
  roomId!: string;

  @ApiProperty({ example: 2, minimum: 0, description: 'Adults in this room' })
  @IsInt()
  @Min(0)
  @Max(20)
  adults!: number;

  @ApiProperty({
    example: [4, 9],
    description: 'Ages (0-17) of the children in this room',
    type: [Number],
  })
  @IsArray()
  @ArrayMaxSize(20)
  @IsInt({ each: true })
  @Min(0, { each: true })
  @Max(17, { each: true })
  children!: number[];
}

/** POST /api/hotel-bookings  (HTL-16, HTL-18) */
export class CreateHotelBookingDto {
  @ApiProperty()
  @IsMongoId()
  hotelId!: string;

  @ApiProperty({ example: '2026-12-20', description: 'YYYY-MM-DD' })
  @Matches(DATE_ONLY, {
    message: 'checkIn must be a date in YYYY-MM-DD format',
  })
  checkIn!: string;

  @ApiProperty({ example: '2026-12-23', description: 'YYYY-MM-DD' })
  @Matches(DATE_ONLY, {
    message: 'checkOut must be a date in YYYY-MM-DD format',
  })
  checkOut!: string;

  @ApiProperty({ type: [RoomSelectionDto] })
  @IsArray()
  @ArrayMinSize(1, { message: 'Select at least one room' })
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => RoomSelectionDto)
  rooms!: RoomSelectionDto[];
}
