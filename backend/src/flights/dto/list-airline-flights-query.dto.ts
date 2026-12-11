import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';
import { FlightStatus } from '../../common/enums';

/** FLT-03 / FLT-30: GET /api/flights/mine?page=&status= */
export class ListAirlineFlightsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({
    enum: FlightStatus,
    enumName: 'FlightStatus',
    default: FlightStatus.SCHEDULED,
    description:
      'Scheduled flights are listed soonest departure first; Departed and Cancelled flights newest first.',
  })
  @IsOptional()
  @IsEnum(FlightStatus)
  status: FlightStatus = FlightStatus.SCHEDULED;
}
