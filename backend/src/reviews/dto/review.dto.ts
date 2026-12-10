import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';
import {
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

/** POST /api/hotel-bookings/:id/review  (HTL-23) */
export class CreateReviewDto {
  @ApiProperty({ minimum: 1, maximum: 5 })
  @IsInt()
  @Min(1)
  @Max(5)
  rating!: number;

  @ApiPropertyOptional({ maxLength: 1000 })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  comment?: string;
}

/** PATCH /api/reviews/:id  (HTL-23) */
export class UpdateReviewDto extends PartialType(CreateReviewDto) {}

/** GET /api/hotels/:id/reviews  (HTL-24), newest first. Page size is fixed by PAGE_SIZE. */
export class ListReviewsQueryDto extends PaginationQueryDto {}

/** POST /api/reviews/:id/reply (HTL-26) */
export class ReplyReviewDto {
  @ApiProperty({ maxLength: 1000 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  comment!: string;
}
