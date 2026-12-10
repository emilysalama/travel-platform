import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsMongoId,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';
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
    description: 'Optional cabin class selection (defaults to current segment cabin)',
  })
  @IsOptional()
  @IsEnum(CabinClass)
  cabinClass?: CabinClass;

  @ApiPropertyOptional({
    example: 0,
    description: 'Segment index to change (0 = outbound, 1 = return on round-trip)',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(1)
  segmentIndex?: number;

  @ApiPropertyOptional({
    example: 'pi_3abc123',
    description: 'Confirmed Stripe PaymentIntent ID when fare difference > 0',
  })
  @IsOptional()
  @IsString()
  paymentIntentId?: string;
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
