import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import type { AuthUser } from '../auth/auth-user.interface';
import { BookingStatus, Role } from '../common/enums';
import { paginate } from '../common/utils/paginate';
import { Hotel, HotelDocument } from '../hotels/schemas/hotel.schema';
import { finishedStaysFilter } from '../hotel-bookings/rules/booking-lifecycle';
import {
  HotelBooking,
  HotelBookingDocument,
} from '../hotel-bookings/schemas/hotel-booking.schema';
import { publicUserName } from '../users/user-display';
import { CreateReviewDto, ListReviewsQueryDto, ReplyReviewDto, UpdateReviewDto } from './dto/review.dto';
import { Review, ReviewDocument } from './schemas/review.schema';

@Injectable()
export class ReviewsService {
  constructor(
    @InjectModel(Review.name) private readonly reviewModel: Model<ReviewDocument>,
    @InjectModel(HotelBooking.name) private readonly bookingModel: Model<HotelBookingDocument>,
    @InjectModel(Hotel.name) private readonly hotelModel: Model<HotelDocument>,
  ) {}

  /** HTL-23: one rating (+ optional comment) per Completed reservation, by its owner. */
  async create(bookingId: string, dto: CreateReviewDto, user: AuthUser, now = new Date()) {
    if (!Types.ObjectId.isValid(bookingId)) {
      throw new NotFoundException('Hotel reservation not found');
    }
    // A Confirmed reservation whose check-out has passed is Completed (GEN-11)
    await this.bookingModel
      .updateOne(
        { _id: new Types.ObjectId(bookingId), ...finishedStaysFilter(now) },
        { $set: { status: BookingStatus.COMPLETED } },
      )
      .exec();

    const booking = await this.bookingModel.findById(bookingId).lean().exec();
    if (!booking) throw new NotFoundException('Hotel reservation not found');
    if (String(booking.userId) !== user.id) {
      throw new ForbiddenException('You can only review your own reservations');
    }
    if (booking.status !== BookingStatus.COMPLETED) {
      throw new BadRequestException(
        'You can only review a reservation after your stay is Completed',
      );
    }
    if (await this.reviewModel.exists({ bookingId: booking._id }).exec()) {
      throw new ConflictException('This reservation already has a review');
    }

    try {
      const review = await this.reviewModel.create({
        userId: booking.userId,
        hotelId: booking.hotelId,
        bookingId: booking._id,
        rating: dto.rating,
        comment: dto.comment,
      });
      return this.toView(review.toObject(), user.name, true);
    } catch (e: any) {
      if (e?.code === 11000) {
        throw new ConflictException('This reservation already has a review');
      }
      throw e;
    }
  }

  /** HTL-23: the author edits their rating and/or comment. */
  async update(id: string, dto: UpdateReviewDto, user: AuthUser) {
    const review = await this.loadOwn(id, user);
    if (dto.rating === undefined && dto.comment === undefined) {
      throw new BadRequestException('Provide a rating or a comment to update');
    }
    const set: Record<string, unknown> = {};
    if (dto.rating !== undefined) set.rating = dto.rating;
    if (dto.comment !== undefined) set.comment = dto.comment;
    const updated = await this.reviewModel
      .findByIdAndUpdate(review._id, { $set: set }, { new: true, runValidators: true })
      .lean()
      .exec();
    return this.toView(updated as any, user.name, true);
  }

  /** HTL-23: the author deletes their review. The average recalculates on the next read. */
  async remove(id: string, user: AuthUser) {
    const review = await this.loadOwn(id, user);
    await this.reviewModel.deleteOne({ _id: review._id }).exec();
    return { id: String(review._id), deleted: true };
  }

  /** HTL-26: owning hotel moderator replies to a review for their hotel. */
  async reply(id: string, dto: ReplyReviewDto, user: AuthUser) {
    if (!Types.ObjectId.isValid(id)) throw new NotFoundException('Review not found');
    const review = await this.reviewModel.findById(id).exec();
    if (!review) throw new NotFoundException('Review not found');

    if (
      user.role !== Role.HOTEL_MODERATOR ||
      !user.providerId ||
      String(review.hotelId) !== String(user.providerId)
    ) {
      throw new ForbiddenException('Only the assigned hotel moderator can reply to this review');
    }

    const comment = dto.comment.trim();
    if (!comment) {
      throw new BadRequestException('Reply comment is required');
    }

    const updated = await this.reviewModel
      .findByIdAndUpdate(
        review._id,
        {
          $set: {
            reply: {
              comment,
              repliedBy: new Types.ObjectId(user.id),
              repliedAt: new Date(),
            },
          },
        },
        { new: true, runValidators: true },
      )
      .lean()
      .exec();

    const users = await this.usersById([review.userId]);
    return this.toView(
      updated as any,
      publicUserName(users.get(String(review.userId))),
      false,
      user,
    );
  }

  /**
   * HTL-24: a hotel's reviews (newest first, 10 per page) with the average rating
   * and number of ratings. Hidden reviews (GEN-10) are visible only to their author
   * and admins, and never count toward the average.
   */
  async listForHotel(hotelId: string, query: ListReviewsQueryDto, viewer?: AuthUser) {
    if (!Types.ObjectId.isValid(hotelId)) throw new NotFoundException('Hotel not found');
    const hid = new Types.ObjectId(hotelId);
    if (!(await this.hotelModel.exists({ _id: hid }).exec())) {
      throw new NotFoundException('Hotel not found');
    }

    const isAdmin = viewer?.role === Role.ADMIN;
    const filter: Record<string, any> = { hotelId: hid };
    if (!isAdmin) {
      filter.$or = viewer
        ? [{ hidden: { $ne: true } }, { userId: new Types.ObjectId(viewer.id) }]
        : [{ hidden: { $ne: true } }];
    }

    const page = await paginate(this.reviewModel, filter, query.page, { sort: { createdAt: -1 } });
    const users = await this.usersById(page.data.map((r: any) => r.userId));

    return {
      ...page,
      data: page.data.map((r: any) =>
        this.toView(r, publicUserName(users.get(String(r.userId))), isAdmin || String(r.userId) === viewer?.id, viewer),
      ),
      summary: await this.summary(hid),
    };
  }

  // ---------------------------------------------------------------------------

  private async loadOwn(id: string, user: AuthUser) {
    if (!Types.ObjectId.isValid(id)) throw new NotFoundException('Review not found');
    const review = await this.reviewModel.findById(id).exec();
    if (!review) throw new NotFoundException('Review not found');
    if (String(review.userId) !== user.id) {
      throw new ForbiddenException('You can only change your own reviews');
    }
    return review;
  }

  /** Average (1 decimal) and count over visible (not hidden) reviews. */
  private async summary(hotelId: Types.ObjectId) {
    const [row] = await this.reviewModel
      .aggregate([
        { $match: { hotelId, hidden: { $ne: true } } },
        { $group: { _id: null, average: { $avg: '$rating' }, count: { $sum: 1 } } },
      ])
      .exec();
    return {
      averageRating: row ? Math.round(row.average * 10) / 10 : null,
      ratingCount: row ? (row.count as number) : 0,
    };
  }

  private async usersById(ids: unknown[]) {
    const unique = [...new Set(ids.map(String))].map((id) => new Types.ObjectId(id));
    if (unique.length === 0) return new Map<string, { name?: string; status?: string }>();
    const rows = await this.reviewModel.db
      .collection('users')
      .find({ _id: { $in: unique } })
      .project({ name: 1, status: 1 })
      .toArray();
    return new Map(rows.map((u) => [String(u._id), { name: u.name as string, status: u.status as string }]));
  }

  private toView(r: any, reviewerName: string, includeFlags: boolean, viewer?: AuthUser) {
    return {
      id: String(r._id),
      hotelId: String(r.hotelId),
      bookingId: String(r.bookingId),
      rating: r.rating,
      comment: r.comment ?? null,
      reviewer: { name: reviewerName },
      isMine: viewer ? String(r.userId) === viewer.id : includeFlags,
      ...(includeFlags && r.hidden ? { hidden: true } : {}),
      ...(r.reply
        ? {
            reply: {
              comment: r.reply.comment,
              repliedAt: r.reply.repliedAt,
            },
          }
        : {}),
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
    };
  }
}
