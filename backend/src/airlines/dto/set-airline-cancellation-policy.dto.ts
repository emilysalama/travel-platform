import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayUnique,
  IsArray,
  IsInt,
  IsNumber,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

export class CancellationTierInputDto {
  @ApiProperty({
    example: 7,
    minimum: 0,
    description: 'Whole number of days before departure.',
  })
  @IsInt()
  @Min(0)
  daysBeforeDeparture: number;

  @ApiProperty({ example: 75, minimum: 0, maximum: 100 })
  @IsNumber()
  @Min(0)
  @Max(100)
  refundPercentage: number;
}

export class SetAirlineCancellationPolicyDto {
  @ApiProperty({
    type: [CancellationTierInputDto],
    example: [
      { daysBeforeDeparture: 7, refundPercentage: 75 },
      { daysBeforeDeparture: 2, refundPercentage: 30 },
    ],
  })
  @IsArray()
  @ArrayUnique((tier: CancellationTierInputDto) => tier.daysBeforeDeparture, {
    message: 'Cancellation thresholds must be unique',
  })
  @ValidateNested({ each: true })
  @Type(() => CancellationTierInputDto)
  cancellationPolicy: CancellationTierInputDto[];
}
