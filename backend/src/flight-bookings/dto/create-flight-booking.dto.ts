import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsMongoId,
  IsNotEmpty,
  IsOptional,
  ValidateNested,
} from 'class-validator';
import { CabinClass } from '../../flights/enums/cabin-class.enum';
import { PassengerDto } from './passenger.dto';
import { IsValidPassengerList } from '../validators/passenger-list.validator';

export class CreateFlightBookingDto {
  @ApiProperty({
    example: '672fd3456789abcd12345678',
    description: 'MongoDB ObjectId of outbound flight',
  })
  @IsNotEmpty()
  @IsMongoId()
  flightId: string;

  @ApiPropertyOptional({
    example: '672fd3456789abcd12345679',
    description: 'MongoDB ObjectId of return flight for round-trip bookings (FLT-12)',
  })
  @IsOptional()
  @IsMongoId()
  returnFlightId?: string;

  @ApiProperty({
    enum: CabinClass,
    example: CabinClass.ECONOMY,
    description: 'Selected cabin class',
  })
  @IsNotEmpty()
  @IsEnum(CabinClass)
  cabinClass: CabinClass;

  @ApiProperty({
    type: [PassengerDto],
    description: 'List of passengers with details and baggage options (FLT-19)',
  })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => PassengerDto)
  @IsValidPassengerList()
  passengers: PassengerDto[];
}
