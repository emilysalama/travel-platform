import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class PublicAirlineResponseDto {
  @ApiProperty({ example: '65a1b2c3d4e5f67890123456' })
  id: string;

  @ApiProperty({ example: 'Cairo Air' })
  name: string;

  @ApiProperty({ example: 'CA' })
  code: string;

  @ApiPropertyOptional({ example: '/api/uploads/images/airline-logo.png' })
  logo?: string;

  @ApiProperty({ example: 200, description: 'Price per extra bag (FLT-08)' })
  extraBagPrice: number;

  @ApiProperty({ example: 2, description: 'Maximum extra bags per passenger (FLT-08)' })
  maxExtraBagsPerPassenger: number;

  @ApiProperty({
    description: 'Cancellation tiers, highest threshold first (FLT-09)',
    example: [
      { daysBeforeDeparture: 7, refundPercentage: 100 },
      { daysBeforeDeparture: 3, refundPercentage: 50 },
    ],
  })
  cancellationPolicy: Array<{
    daysBeforeDeparture: number;
    refundPercentage: number;
  }>;
}
