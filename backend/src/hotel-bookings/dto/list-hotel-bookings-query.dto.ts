import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';

export const BOOKING_GROUPS = ['upcoming', 'past', 'cancelled'] as const;
export type BookingGroup = (typeof BOOKING_GROUPS)[number];

/** GET /api/hotel-bookings  (HTL-20). Page size is fixed by PAGE_SIZE (GEN-05). */
export class ListHotelBookingsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: BOOKING_GROUPS })
  @IsOptional()
  @IsIn(BOOKING_GROUPS)
  group?: BookingGroup;
}
