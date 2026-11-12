import {
  IsString,
  IsNotEmpty,
  IsInt,
  IsNumber,
  Min,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateRoomDto {
  @ApiProperty({ example: 'Deluxe Room 101' })
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiProperty({ example: 'Deluxe' })
  @IsString()
  @IsNotEmpty()
  type!: string;

  @ApiProperty({ example: 2, minimum: 1 })
  @IsInt()
  @Min(1)
  numberOfBeds!: number;

  @ApiProperty({ example: 3, minimum: 1 })
  @IsInt()
  @Min(1)
  maxOccupancy!: number;

  @ApiProperty({ example: 1500, minimum: 0.01 })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  pricePerNight!: number;
}