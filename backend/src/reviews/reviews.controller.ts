import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../auth/auth-user.interface';
import { CurrentUser, Public, Roles } from '../auth/decorators';
import { ACCESS_COOKIE } from '../common/constants';
import { Role } from '../common/enums';
import { CreateReviewDto, ListReviewsQueryDto, ReplyReviewDto, UpdateReviewDto } from './dto/review.dto';
import { ReviewsService } from './reviews.service';

@ApiTags('Reviews')
@Controller()
export class ReviewsController {
  constructor(private readonly reviews: ReviewsService) {}

  @Post('hotel-bookings/:id/review')
  @ApiCookieAuth(ACCESS_COOKIE)
  @ApiOperation({
    summary: 'Review a completed stay',
    description:
      'One rating (1-5) and an optional comment (max 1000 characters) per Completed reservation, regardless of the number of rooms (HTL-23).',
  })
  @ApiResponse({ status: 400, description: 'Reservation is not Completed yet' })
  @ApiResponse({ status: 403, description: 'Not your reservation' })
  @ApiResponse({ status: 409, description: 'This reservation already has a review' })
  create(@Param('id') id: string, @Body() dto: CreateReviewDto, @CurrentUser() user: AuthUser) {
    return this.reviews.create(id, dto, user);
  }

  @Patch('reviews/:id')
  @ApiCookieAuth(ACCESS_COOKIE)
  @ApiOperation({ summary: 'Edit my review', description: 'Only the author can edit (HTL-23).' })
  @ApiResponse({ status: 403, description: 'Not your review' })
  update(@Param('id') id: string, @Body() dto: UpdateReviewDto, @CurrentUser() user: AuthUser) {
    return this.reviews.update(id, dto, user);
  }

  @Delete('reviews/:id')
  @ApiCookieAuth(ACCESS_COOKIE)
  @ApiOperation({ summary: 'Delete my review', description: 'Only the author can delete (HTL-23).' })
  @ApiResponse({ status: 403, description: 'Not your review' })
  remove(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.reviews.remove(id, user);
  }

  @Post('reviews/:id/reply')
  @Roles(Role.HOTEL_MODERATOR)
  @ApiCookieAuth(ACCESS_COOKIE)
  @ApiOperation({
    summary: 'Reply to a hotel review (HTL-26)',
    description: 'Allows the owning hotel moderator to post or update a reply to a review on their hotel.',
  })
  @ApiResponse({ status: 403, description: 'Not the assigned hotel moderator' })
  reply(@Param('id') id: string, @Body() dto: ReplyReviewDto, @CurrentUser() user: AuthUser) {
    return this.reviews.reply(id, dto, user);
  }

  @Public()
  @Get('hotels/:id/reviews')
  @ApiOperation({
    summary: "A hotel's reviews",
    description:
      'Average rating, number of ratings and reviews, newest first, 10 per page. Reviewers who deactivated their account show as "Deleted user" (HTL-24, ACC-12).',
  })
  @ApiResponse({ status: 404, description: 'Hotel not found' })
  list(@Param('id') id: string, @Query() query: ListReviewsQueryDto, @CurrentUser() viewer?: AuthUser) {
    return this.reviews.listForHotel(id, query, viewer);
  }
}
