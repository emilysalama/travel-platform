import { BadRequestException } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { Types } from 'mongoose';
import { FlightBooking } from '../flight-bookings/schemas/flight-booking.schema';
import { HotelBooking } from '../hotel-bookings/schemas/hotel-booking.schema';
import { Hotel } from '../hotels/schemas/hotel.schema';
import { AdminAnalyticsService } from './admin-analytics.service';

describe('AdminAnalyticsService (BON-01)', () => {
  let service: AdminAnalyticsService;
  const hotelId = new Types.ObjectId();

  let flightBookingModel: any;
  let hotelBookingModel: any;
  let hotelModel: any;

  beforeEach(async () => {
    flightBookingModel = { find: jest.fn() };
    hotelBookingModel = { find: jest.fn() };
    hotelModel = { find: jest.fn() };

    const module = await Test.createTestingModule({
      providers: [
        AdminAnalyticsService,
        { provide: getModelToken(FlightBooking.name), useValue: flightBookingModel },
        { provide: getModelToken(HotelBooking.name), useValue: hotelBookingModel },
        { provide: getModelToken(Hotel.name), useValue: hotelModel },
      ],
    }).compile();

    service = module.get(AdminAnalyticsService);
  });

  it('aggregates bookings and revenue per airline and hotel', async () => {
    flightBookingModel.find.mockReturnValue({
      select: () => ({
        lean: () => ({
          exec: () =>
            Promise.resolve([
              { segments: [{ airlineName: 'EgyptAir' }], totalAmount: 500 },
              { segments: [{ airlineName: 'EgyptAir' }], totalAmount: 300 },
            ]),
        }),
      }),
    });
    hotelBookingModel.find.mockReturnValue({
      select: () => ({
        lean: () => ({
          exec: () => Promise.resolve([{ hotelId, totalPrice: 420 }]),
        }),
      }),
    });
    hotelModel.find.mockReturnValue({
      select: () => ({
        lean: () => ({
          exec: () => Promise.resolve([{ _id: hotelId, name: 'Nile Grand' }]),
        }),
      }),
    });

    const result = await service.getAnalytics('2026-12-01', '2026-12-31');
    expect(result.summary.totalBookings).toBe(3);
    expect(result.summary.totalRevenue).toBe(1220);
    expect(result.airlines).toEqual([
      { providerId: 'EgyptAir', providerName: 'EgyptAir', bookingCount: 2, revenue: 800 },
    ]);
    expect(result.hotels).toEqual([
      { providerId: hotelId.toHexString(), providerName: 'Nile Grand', bookingCount: 1, revenue: 420 },
    ]);
  });

  it('rejects when from date is after to date', async () => {
    await expect(
      service.getAnalytics('2026-12-31', '2026-12-01'),
    ).rejects.toThrow(BadRequestException);
  });
});
