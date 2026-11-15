import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { Connection, Model, Types } from 'mongoose';
import { BookingStatus } from '../common/enums';
import { PAGE_SIZE } from '../common/constants';
import { buildPage, Paginated } from '../common/utils/paginate';
import {
  FlightBooking,
  FlightBookingDocument,
} from '../flight-bookings/schemas/flight-booking.schema';
import {
  HotelBooking,
  HotelBookingDocument,
} from '../hotel-bookings/schemas/hotel-booking.schema';
import { AdminBookingsQueryDto } from './dto/admin-bookings-query.dto';
import { PaymentBookingType } from './enums/payment.enums';
import { PLATFORM_CURRENCY } from './payments.service';

export interface AdminBookingItem {
  id: string;
  type: PaymentBookingType;
  reference: string | null;
  user: {
    id: string;
    name: string | null;
    email: string | null;
  };
  provider: {
    id: string | null;
    name: string | null;
  };
  dates: {
    start: Date | null;
    end: Date | null;
  };
  amount: number;
  currency: string;
  status: BookingStatus;
  createdAt: Date;
}

interface PopulatedUserLean {
  _id: Types.ObjectId;
  name?: string;
  email?: string;
}

interface FlightBookingLean {
  _id: Types.ObjectId;
  bookingReference: string;
  user: PopulatedUserLean | Types.ObjectId;
  status: BookingStatus;
  totalAmount: number;
  currency: string;
  segments: Array<{
    airlineId?: Types.ObjectId;
    airlineName?: string;
    departureTime?: Date;
    arrivalTime?: Date;
  }>;
  createdAt: Date;
}

interface HotelBookingLean {
  _id: Types.ObjectId;
  reference?: string;
  userId: PopulatedUserLean | Types.ObjectId;
  hotelId: Types.ObjectId;
  checkIn: Date;
  checkOut: Date;
  totalPrice: number;
  status: BookingStatus;
  createdAt: Date;
}

@Injectable()
export class AdminBookingsService {
  constructor(
    @InjectModel(FlightBooking.name)
    private readonly flightBookingModel: Model<FlightBookingDocument>,
    @InjectModel(HotelBooking.name)
    private readonly hotelBookingModel: Model<HotelBookingDocument>,
    @InjectConnection()
    private readonly connection: Connection,
  ) {}

  async listAllBookings(
    query: AdminBookingsQueryDto,
  ): Promise<Paginated<AdminBookingItem>> {
    const page = query.page ?? 1;
    const fromDate = query.from ? new Date(query.from) : undefined;
    const toDate = query.to ? this.normalizeEndDate(query.to) : undefined;

    if (fromDate && toDate && fromDate > toDate) {
      throw new BadRequestException('from date cannot be after to date');
    }

    const includeFlights =
      !query.type || query.type === PaymentBookingType.FLIGHT;
    const includeHotels =
      !query.type || query.type === PaymentBookingType.HOTEL;

    const [flightItems, hotelItems] = await Promise.all([
      includeFlights
        ? this.fetchFlightBookings(query.status, fromDate, toDate)
        : Promise.resolve([]),
      includeHotels
        ? this.fetchHotelBookings(query.status, fromDate, toDate)
        : Promise.resolve([]),
    ]);

    const combined = [...flightItems, ...hotelItems].sort(
      (a, b) => b.createdAt.getTime() - a.createdAt.getTime(),
    );

    const total = combined.length;
    const start = (page - 1) * PAGE_SIZE;
    const paged = combined.slice(start, start + PAGE_SIZE);

    return buildPage(paged, total, page);
  }

  private normalizeEndDate(raw: string): Date {
    const d = new Date(raw);
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw.trim())) {
      d.setUTCHours(23, 59, 59, 999);
    }
    return d;
  }

  private async fetchFlightBookings(
    status?: BookingStatus,
    fromDate?: Date,
    toDate?: Date,
  ): Promise<AdminBookingItem[]> {
    const filter: Record<string, unknown> = {};
    if (status) filter.status = status;

    if (fromDate || toDate) {
      const dateCond: Record<string, Date> = {};
      if (fromDate) dateCond.$gte = fromDate;
      if (toDate) dateCond.$lte = toDate;
      filter['segments.0.departureTime'] = dateCond;
    }

    const docs = (await this.flightBookingModel
      .find(filter)
      .populate('user', 'name email')
      .lean()
      .exec()) as unknown as FlightBookingLean[];

    return docs.map((doc) => {
      const firstSeg = doc.segments?.[0];
      const lastSeg = doc.segments?.[doc.segments.length - 1];
      const userObj = this.extractUser(doc.user);

      return {
        id: doc._id.toString(),
        type: PaymentBookingType.FLIGHT,
        reference: doc.bookingReference,
        user: userObj,
        provider: {
          id: firstSeg?.airlineId ? firstSeg.airlineId.toString() : null,
          name: firstSeg?.airlineName ?? null,
        },
        dates: {
          start: firstSeg?.departureTime ?? null,
          end: lastSeg?.arrivalTime ?? null,
        },
        amount: doc.totalAmount,
        currency: doc.currency || PLATFORM_CURRENCY,
        status: doc.status,
        createdAt: doc.createdAt,
      };
    });
  }

  private async fetchHotelBookings(
    status?: BookingStatus,
    fromDate?: Date,
    toDate?: Date,
  ): Promise<AdminBookingItem[]> {
    const filter: Record<string, unknown> = {};
    if (status) filter.status = status;

    if (fromDate || toDate) {
      const dateCond: Record<string, Date> = {};
      if (fromDate) dateCond.$gte = fromDate;
      if (toDate) dateCond.$lte = toDate;
      filter.checkIn = dateCond;
    }

    const docs = (await this.hotelBookingModel
      .find(filter)
      .populate('userId', 'name email')
      .lean()
      .exec()) as unknown as HotelBookingLean[];

    const hotelNameMap = await this.loadHotelNames(
      docs.map((d) => d.hotelId?.toString()).filter(Boolean),
    );

    return docs.map((doc) => {
      const hotelIdStr = doc.hotelId ? doc.hotelId.toString() : null;
      return {
        id: doc._id.toString(),
        type: PaymentBookingType.HOTEL,
        reference: doc.reference ?? null,
        user: this.extractUser(doc.userId),
        provider: {
          id: hotelIdStr,
          name: hotelIdStr ? (hotelNameMap.get(hotelIdStr) ?? null) : null,
        },
        dates: {
          start: doc.checkIn,
          end: doc.checkOut,
        },
        amount: doc.totalPrice,
        currency: PLATFORM_CURRENCY,
        status: doc.status,
        createdAt: doc.createdAt,
      };
    });
  }

  private async loadHotelNames(
    hotelIds: string[],
  ): Promise<Map<string, string>> {
    const map = new Map<string, string>();
    const hotelModel = this.connection.models['Hotel'];
    if (!hotelModel || hotelIds.length === 0) return map;

    const uniqueIds = [...new Set(hotelIds)].map(
      (id) => new Types.ObjectId(id),
    );
    const hotels = (await hotelModel
      .find({ _id: { $in: uniqueIds } })
      .select('name')
      .lean()
      .exec()) as Array<{ _id: Types.ObjectId; name?: string }>;

    for (const h of hotels) {
      if (h.name) map.set(h._id.toString(), h.name);
    }
    return map;
  }

  private extractUser(
    raw: PopulatedUserLean | Types.ObjectId | null | undefined,
  ): {
    id: string;
    name: string | null;
    email: string | null;
  } {
    if (raw instanceof Types.ObjectId) {
      return {
        id: raw.toString(),
        name: null,
        email: null,
      };
    }
    if (raw && typeof raw === 'object' && '_id' in raw) {
      return {
        id: raw._id.toString(),
        name: raw.name ?? null,
        email: raw.email ?? null,
      };
    }
    return {
      id: '',
      name: null,
      email: null,
    };
  }
}
