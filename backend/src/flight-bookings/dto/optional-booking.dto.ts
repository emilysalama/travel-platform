import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsMongoId, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { CabinClass } from '../../flights/enums/cabin-class.enum';

export class ChangeFlightDto {
  @ApiProperty({
    example: '672fd3456789abcd12345688',
    description: 'MongoDB ObjectId of the new flight',
  })
  @IsNotEmpty()
  @IsMongoId()
  newFlightId: string;

  @ApiPropertyOptional({
    enum: CabinClass,
    example: CabinClass.ECONOMY,
    description: 'Optional new cabin class selection',
  })
  @IsOptional()
  @IsEnum(CabinClass)
  cabinClass?: CabinClass;
}

export class SelectSeatDto {
  @ApiProperty({
    example: 'A12345678',
    description: 'Passport or ID of the passenger selecting a seat',
  })
  @IsNotEmpty()
  @IsString()
  passengerPassport: string;

  @ApiProperty({ example: '14B', description: 'Assigned seat number' })
  @IsNotEmpty()
  @IsString()
  seatNumber: string;
}
