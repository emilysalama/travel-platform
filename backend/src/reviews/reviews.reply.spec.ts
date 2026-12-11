import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { Types } from 'mongoose';
import { Role } from '../common/enums';
import { HotelBooking } from '../hotel-bookings/schemas/hotel-booking.schema';
import { Hotel } from '../hotels/schemas/hotel.schema';
import { ReviewsService } from './reviews.service';
import { Review } from './schemas/review.schema';

describe('ReviewsService hotel moderator reply (HTL-26)', () => {
  let service: ReviewsService;
  const hotelId = new Types.ObjectId();
  const otherHotelId = new Types.ObjectId();
  const reviewId = new Types.ObjectId();
  const reviewerId = new Types.ObjectId();
  const modId = new Types.ObjectId();

  let reviewModel: any;

  beforeEach(async () => {
    reviewModel = {
      findById: jest.fn(),
      findByIdAndUpdate: jest.fn(),
      db: {
        collection: jest.fn().mockReturnValue({
          find: jest.fn().mockReturnValue({
            project: jest.fn().mockReturnValue({
              toArray: jest.fn().mockResolvedValue([{ _id: reviewerId, name: 'Guest' }]),
            }),
          }),
        }),
      },
    };

    const module = await Test.createTestingModule({
      providers: [
        ReviewsService,
        { provide: getModelToken(Review.name), useValue: reviewModel },
        { provide: getModelToken(HotelBooking.name), useValue: {} },
        { provide: getModelToken(Hotel.name), useValue: {} },
      ],
    }).compile();

    service = module.get(ReviewsService);
  });

  it('allows the owning hotel moderator to reply to a review', async () => {
    const repliedAt = new Date();
    reviewModel.findById.mockReturnValue({
      exec: () => Promise.resolve({ _id: reviewId, hotelId, userId: reviewerId }),
    });
    reviewModel.findByIdAndUpdate.mockReturnValue({
      lean: () => ({
        exec: () =>
          Promise.resolve({
            _id: reviewId,
            hotelId,
            bookingId: new Types.ObjectId(),
            userId: reviewerId,
            rating: 5,
            comment: 'Lovely stay',
            reply: { comment: 'Thank you!', repliedBy: modId, repliedAt },
            createdAt: new Date(),
            updatedAt: new Date(),
          }),
      }),
    });

    const result: any = await service.reply(
      reviewId.toHexString(),
      { comment: 'Thank you!' },
      {
        id: modId.toHexString(),
        email: 'mod@hotel.com',
        role: Role.HOTEL_MODERATOR,
        providerId: hotelId.toHexString(),
        mustChangePassword: false,
      },
    );

    expect(result.reply).toEqual({ comment: 'Thank you!', repliedAt });
  });

  it('rejects a moderator from a different hotel', async () => {
    reviewModel.findById.mockReturnValue({
      exec: () => Promise.resolve({ _id: reviewId, hotelId, userId: reviewerId }),
    });

    await expect(
      service.reply(
        reviewId.toHexString(),
        { comment: 'Hi' },
        {
          id: modId.toHexString(),
          email: 'mod2@hotel.com',
          role: Role.HOTEL_MODERATOR,
          providerId: otherHotelId.toHexString(),
          mustChangePassword: false,
        },
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('throws NotFoundException when review does not exist', async () => {
    reviewModel.findById.mockReturnValue({ exec: () => Promise.resolve(null) });

    await expect(
      service.reply(
        reviewId.toHexString(),
        { comment: 'Hi' },
        {
          id: modId.toHexString(),
          email: 'mod@hotel.com',
          role: Role.HOTEL_MODERATOR,
          providerId: hotelId.toHexString(),
          mustChangePassword: false,
        },
      ),
    ).rejects.toThrow(NotFoundException);
  });
});
