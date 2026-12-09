import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { BookingStatus } from '../common/enums';
import { FlightBooking } from '../flight-bookings/schemas/flight-booking.schema';
import { HotelBooking } from '../hotel-bookings/schemas/hotel-booking.schema';
import { Hotel } from '../hotels/schemas/hotel.schema';

const REVENUE_STATUSES = [BookingStatus.CONFIRMED, BookingStatus.COMPLETED];

export interface ProviderAnalyticsRow {
  providerId: string;
  providerName: string;
  bookingCount: number;
  revenue: number;
}

@Injectable()
export class AdminAnalyticsService {
  constructor(
    @InjectModel(FlightBooking.name)
    private readonly flightBookingModel: Model<FlightBooking>,
    @InjectModel(HotelBooking.name)
    private readonly hotelBookingModel: Model<HotelBooking>,
    @InjectModel(Hotel.name)
    private readonly hotelModel: Model<Hotel>,
  ) {}

  async getAnalytics(from?: string, to?: string) {
    const dateFilter: Record<string, Date> = {};
    if (from) {
      const parsedFrom = new Date(`${from}T00:00:00.000Z`);
      if (Number.isNaN(parsedFrom.getTime())) {
        throw new BadRequestException('Invalid "from" date (expected YYYY-MM-DD)');
      }
      dateFilter.$gte = parsedFrom;
    }
    if (to) {
      const parsedTo = new Date(`${to}T23:59:59.999Z`);
      if (Number.isNaN(parsedTo.getTime())) {
        throw new BadRequestException('Invalid "to" date (expected YYYY-MM-DD)');
      }
      dateFilter.$lte = parsedTo;
    }
    if (dateFilter.$gte && dateFilter.$lte && dateFilter.$gte > dateFilter.$lte) {
      throw new BadRequestException('"from" date must be on or before "to" date');
    }

    const match: Record<string, unknown> = {
      status: { $in: REVENUE_STATUSES },
    };
    if (Object.keys(dateFilter).length > 0) {
      match.createdAt = dateFilter;
    }

    const [flightBookings, hotelBookings] = await Promise.all([
      this.flightBookingModel
        .find(match)
        .select('segments totalAmount')
        .lean()
        .exec(),
      this.hotelBookingModel
        .find(match)
        .select('hotelId totalPrice')
        .lean()
        .exec(),
    ]);

    // Aggregate flight bookings by outbound airlineName
    const airlineMap = new Map<string, ProviderAnalyticsRow>();
    let flightRevenue = 0;
    for (const fb of flightBookings as any[]) {
      const amount = Number(fb.totalAmount ?? 0);
      flightRevenue += amount;
      const name = fb.segments?.[0]?.airlineName || 'Unknown airline';
      const existing = airlineMap.get(name) ?? {
        providerId: name,
        providerName: name,
        bookingCount: 0,
        revenue: 0,
      };
      existing.bookingCount += 1;
      existing.revenue = Number((existing.revenue + amount).toFixed(2));
      airlineMap.set(name, existing);
    }

    // Aggregate hotel bookings by hotelId and resolve hotel names
    const hotelIds = [
      ...new Set((hotelBookings as any[]).map((hb) => String(hb.hotelId))),
    ];
    const hotelDocs =
      hotelIds.length > 0
        ? await this.hotelModel
            .find({ _id: { $in: hotelIds } })
            .select('name')
            .lean()
            .exec()
        : [];
    const hotelNameById = new Map(
      (hotelDocs as any[]).map((h) => [String(h._id), h.name as string]),
    );

    const hotelMap = new Map<string, ProviderAnalyticsRow>();
    let hotelRevenue = 0;
    for (const hb of hotelBookings as any[]) {
      const amount = Number(hb.totalPrice ?? 0);
      hotelRevenue += amount;
      const id = String(hb.hotelId);
      const existing = hotelMap.get(id) ?? {
        providerId: id,
        providerName: hotelNameById.get(id) ?? 'Unknown hotel',
        bookingCount: 0,
        revenue: 0,
      };
      existing.bookingCount += 1;
      existing.revenue = Number((existing.revenue + amount).toFixed(2));
      hotelMap.set(id, existing);
    }

    const airlines = [...airlineMap.values()].sort((a, b) => b.revenue - a.revenue);
    const hotels = [...hotelMap.values()].sort((a, b) => b.revenue - a.revenue);

    return {
      period: { from: from ?? null, to: to ?? null },
      summary: {
        totalBookings: flightBookings.length + hotelBookings.length,
        totalRevenue: Number((flightRevenue + hotelRevenue).toFixed(2)),
        flightBookings: flightBookings.length,
        flightRevenue: Number(flightRevenue.toFixed(2)),
        hotelBookings: hotelBookings.length,
        hotelRevenue: Number(hotelRevenue.toFixed(2)),
        currency: 'USD',
      },
      airlines,
      hotels,
    };
  }
}
