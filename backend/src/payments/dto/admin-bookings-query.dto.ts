import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsEnum, IsOptional } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';
import { BookingStatus } from '../../common/enums';
import { PaymentBookingType } from '../enums/payment.enums';

export class AdminBookingsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: PaymentBookingType })
  @IsOptional()
  @IsEnum(PaymentBookingType)
  type?: PaymentBookingType;

  @ApiPropertyOptional({ enum: BookingStatus })
  @IsOptional()
  @IsEnum(BookingStatus)
  status?: BookingStatus;

  @ApiPropertyOptional({
    example: '2026-11-01',
    description: 'Start date filter (ISO 8601)',
  })
  @IsOptional()
  @IsDateString()
  from?: string;

  @ApiPropertyOptional({
    example: '2026-12-31',
    description: 'End date filter (ISO 8601)',
  })
  @IsOptional()
  @IsDateString()
  to?: string;
}
