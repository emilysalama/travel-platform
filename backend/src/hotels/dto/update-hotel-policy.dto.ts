import {
  IsArray,
  IsInt,
  IsNumber,
  IsOptional,
  Matches,
  Max,
  Min,
  ValidateNested,
  ArrayUnique,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CancellationTierDto {
  @ApiProperty({
    example: 7,
    minimum: 0,
    description: 'Days before check-in',
  })
  @IsInt()
  @Min(0)
  daysBefore!: number;

  @ApiProperty({
    example: 100,
    minimum: 0,
    maximum: 100,
  })
  @IsNumber()
  @Min(0)
  @Max(100)
  refundPercentage!: number;
}

export class UpdateHotelPolicyDto {
  @ApiPropertyOptional({
    example: '14:00',
    description: 'Check-in time in HH:mm format',
  })
  @IsOptional()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, {
    message: 'checkInTime must be in HH:mm format',
  })
  checkInTime?: string;

  @ApiPropertyOptional({
    example: '12:00',
    description: 'Check-out time in HH:mm format',
  })
  @IsOptional()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, {
    message: 'checkOutTime must be in HH:mm format',
  })
  checkOutTime?: string;

  @ApiPropertyOptional({
    type: [CancellationTierDto],
    example: [
      { daysBefore: 7, refundPercentage: 100 },
      { daysBefore: 3, refundPercentage: 50 },
      { daysBefore: 0, refundPercentage: 0 },
    ],
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CancellationTierDto)
  @ArrayUnique((tier: CancellationTierDto) => tier.daysBefore, {
    message: 'Cancellation tier thresholds must be unique',
  })
  cancellationTiers?: CancellationTierDto[];
}