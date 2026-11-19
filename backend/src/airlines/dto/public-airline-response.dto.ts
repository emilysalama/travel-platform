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
}
