import { ApiProperty } from '@nestjs/swagger';
import { IsInt, IsNumber, IsPositive, Min } from 'class-validator';

export class SetAirlineBaggagePolicyDto {
  @ApiProperty({
    example: 50,
    minimum: 0,
    exclusiveMinimum: true,
    description: 'Price charged for each extra bag.',
  })
  @IsNumber()
  @IsPositive()
  extraBagPrice: number;

  @ApiProperty({
    example: 2,
    minimum: 0,
    description: 'Maximum extra bags allowed per passenger.',
  })
  @IsInt()
  @Min(0)
  maxExtraBagsPerPassenger: number;
}
