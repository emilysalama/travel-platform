import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { BookingStatus } from '../../common/enums';
import { buildPage, Paginated } from '../../common/utils/paginate';
import { Hotel, HotelDocument } from '../../hotels/schemas/hotel.schema';
import { Room, RoomDocument } from '../../hotels/schemas/room.schema';
import {
  RoomAvailability,
  RoomAvailabilityDocument,
} from '../../hotels/schemas/room-availability.schema';
import { Review, ReviewDocument } from '../../reviews/schemas/review.schema';
import { StayQueryDto, SearchHotelsQueryDto } from '../dto/search-hotels-query.dto';
import { validateStay } from '../rules/booking-rules';
import { HotelBooking, HotelBookingDocument } from '../schemas/hotel-booking.schema';
import {
  canHostGuests,
  cheapestPrice,
  escapeRegex,
  FreeRoom,
  isStayCovered,
} from './room-coverage';

type Stay = { checkIn: Date; checkOut: Date; nights: number };

@Injectable()
export class HotelSearchService {
  constructor(
    @InjectModel(Hotel.name) private readonly hotelModel: Model<HotelDocument>,
    @InjectModel(Room.name) private readonly roomModel: Model<RoomDocument>,
    @InjectModel(RoomAvailability.name)
    private readonly availabilityModel: Model<RoomAvailabilityDocument>,
    @InjectModel(HotelBooking.name)
    private readonly bookingModel: Model<HotelBookingDocument>,
    @InjectModel(Review.name) private readonly reviewModel: Model<ReviewDocument>,
  ) {}

  /**
   * HTL-11 + HTL-12: active hotels in a city/country that have `rooms` free
   * rooms for the whole stay whose combined capacity covers the guests, with
   * price / rating filters and sorting. Also reused by ITN-25.
   */
  async search(q: SearchHotelsQueryDto, now = new Date()): Promise<Paginated<any>> {
    const stay = validateStay(q.checkIn, q.checkOut, now);
    if (q.minPrice != null && q.maxPrice != null && q.minPrice > q.maxPrice) {
      throw new BadRequestException('minPrice cannot be greater than maxPrice');
    }

    const place = new RegExp(`^${escapeRegex(q.destination.trim())}$`, 'i');
    const hotels = await this.hotelModel
      .find({ isActive: true, $or: [{ city: place }, { country: place }] })
      .lean()
      .exec();
    if (hotels.length === 0) return buildPage([], 0, q.page);

    const hotelIds = hotels.map((h) => String(h._id));
    const [free, ratings] = await Promise.all([
      this.freeRoomsByHotel(hotelIds, stay, now),
      this.ratingsByHotel(hotelIds),
    ]);

    let results = hotels
      .map((h) => {
        const rooms = free.get(String(h._id)) ?? [];
        const rating = ratings.get(String(h._id));
        return {
          rooms,
          item: {
            id: String(h._id),
            name: h.name,
            address: h.address,
            city: h.city,
            country: h.country,
            starClass: h.starClass,
            photos: h.photos,
            amenities: h.amenities,
            availableRooms: rooms.length,
            pricePerNight: rooms.length ? cheapestPrice(rooms) : 0,
            averageRating: rating?.average ?? null,
            ratingCount: rating?.count ?? 0,
          },
        };
      })
      .filter((r) => canHostGuests(r.rooms, q.guests, q.rooms))
      .map((r) => r.item);

    if (q.minPrice != null) results = results.filter((r) => r.pricePerNight >= q.minPrice!);
    if (q.maxPrice != null) results = results.filter((r) => r.pricePerNight <= q.maxPrice!);
    if (q.minRating != null) {
      results = results.filter((r) => r.averageRating !== null && r.averageRating >= q.minRating!);
    }

    const dir = q.order === 'desc' ? -1 : 1;
    results.sort((a, b) => {
      let diff: number;
      if (q.sortBy === 'rating') {
        // unrated hotels always last, whatever the direction
        if (a.averageRating === null && b.averageRating === null) diff = 0;
        else if (a.averageRating === null) return 1;
        else if (b.averageRating === null) return -1;
        else diff = (a.averageRating - b.averageRating) * dir;
      } else {
        diff = (a.pricePerNight - b.pricePerNight) * dir;
      }
      return diff !== 0 ? diff : a.name.localeCompare(b.name);
    });

    const page = q.page ?? 1;
    const start = (page - 1) * 10;
    return buildPage(results.slice(start, start + 10), results.length, page);
  }

  /** HTL-15: every room of one hotel that is free for the dates, with the stay price. */
  async availableRooms(hotelId: string, q: StayQueryDto, now = new Date()) {
    if (!Types.ObjectId.isValid(hotelId)) throw new NotFoundException('Hotel not found');
    const stay = validateStay(q.checkIn, q.checkOut, now);

    const hotel = await this.hotelModel
      .findOne({ _id: new Types.ObjectId(hotelId), isActive: true })
      .lean()
      .exec();
    if (!hotel) throw new NotFoundException('Hotel not found or not available');

    const free = (await this.freeRoomsByHotel([hotelId], stay, now)).get(hotelId) ?? [];
    const rooms = free
      .sort((a, b) => a.pricePerNight - b.pricePerNight)
      .map((r) => ({
        ...r,
        totalPrice: Math.round(r.pricePerNight * stay.nights * 100) / 100,
      }));

    const page = q.page ?? 1;
    const start = (page - 1) * 10;
    return {
      ...buildPage(rooms.slice(start, start + 10), rooms.length, page),
      stay: {
        checkIn: q.checkIn,
        checkOut: q.checkOut,
        nights: stay.nights,
      },
    };
  }

  // ---------------------------------------------------------------------------

  /** hotelId -> rooms that are active, open for the whole stay and not reserved. */
  private async freeRoomsByHotel(
    hotelIds: string[],
    stay: Stay,
    now: Date,
  ): Promise<Map<string, FreeRoom[]>> {
    const ids = hotelIds.map((id) => new Types.ObjectId(id));
    const rooms = await this.roomModel
      .find({ hotelId: { $in: ids }, isActive: true })
      .lean()
      .exec();
    const result = new Map<string, FreeRoom[]>();
    if (rooms.length === 0) return result;

    const roomIds = rooms.map((r) => r._id);
    const [ranges, bookings] = await Promise.all([
      this.availabilityModel
        .find({
          roomId: { $in: roomIds },
          startDate: { $lt: stay.checkOut },
          endDate: { $gt: stay.checkIn },
        })
        .lean()
        .exec(),
      this.bookingModel
        .find({
          hotelId: { $in: ids },
          status: { $in: [BookingStatus.CONFIRMED, BookingStatus.PENDING_PAYMENT] },
          checkIn: { $lt: stay.checkOut },
          checkOut: { $gt: stay.checkIn },
        })
        .lean()
        .exec(),
    ]);

    // Rooms taken by a Confirmed reservation or a live (unexpired) hold
    const taken = new Set<string>();
    for (const b of bookings) {
      const live =
        b.status === BookingStatus.CONFIRMED ||
        (b.holdExpiresAt != null && new Date(b.holdExpiresAt) > now);
      if (live) for (const r of b.rooms) taken.add(String(r.roomId));
    }

    const rangesByRoom = new Map<string, any[]>();
    for (const r of ranges) {
      const key = String(r.roomId);
      rangesByRoom.set(key, [...(rangesByRoom.get(key) ?? []), r]);
    }

    for (const room of rooms) {
      const id = String(room._id);
      if (taken.has(id)) continue;
      if (!isStayCovered(rangesByRoom.get(id) ?? [], stay.checkIn, stay.checkOut)) continue;
      const hid = String(room.hotelId);
      result.set(hid, [
        ...(result.get(hid) ?? []),
        {
          id,
          name: room.name,
          type: room.type,
          numberOfBeds: room.numberOfBeds,
          maxOccupancy: room.maxOccupancy,
          pricePerNight: room.pricePerNight,
        },
      ]);
    }
    return result;
  }

  /** hotelId -> { average (1 decimal), count } from the reviews collection (HTL-12, HTL-24). */
  private async ratingsByHotel(hotelIds: string[]) {
    const rows = await this.reviewModel
      .aggregate([
        {
          $match: {
            hotelId: { $in: hotelIds.map((id) => new Types.ObjectId(id)) },
            hidden: { $ne: true }, // hidden reviews never count (GEN-10)
          },
        },
        { $group: { _id: '$hotelId', average: { $avg: '$rating' }, count: { $sum: 1 } } },
      ])
      .exec();
    return new Map(
      rows.map((r: any) => [
        String(r._id),
        { average: Math.round(r.average * 10) / 10, count: r.count as number },
      ]),
    );
  }
}