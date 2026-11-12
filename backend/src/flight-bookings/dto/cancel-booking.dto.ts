import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';

export class CancelFlightBookingDto {
  @ApiPropertyOptional({
    example: 'Change of travel plans',
    description: 'Optional cancellation reason',
  })
  @IsOptional()
  @IsString()
  reason?: string;
}
