import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { BookingStatus } from '../common/enums';
import { Paginated, paginate } from '../common/utils/paginate';
import { CreateHotelBookingDto } from './dto/create-hotel-booking.dto';
import {
  assertNoConflicts,
  assertNoDuplicateRooms,
  assertRoomsBookable,
  computeTotal,
  ExistingReservation,
  findConflictingRoomIds,
  holdExpiry,
  isBlocking,
  Stay,
  validateGuests,
  validateStay,
} from './rules/booking-rules';
import type {
  BookedRoomInfo,
  HotelReservationReader,
  HotelReservationSummary,
} from './rules/hotel-reservation-reader';
import {
  ROOM_INVENTORY,
  type RoomInventoryPort,
} from './rules/room-inventory.port';
import {
  HotelBooking,
  HotelBookingDocument,
} from './schemas/hotel-booking.schema';

@Injectable()
export class HotelBookingsService implements HotelReservationReader {
  constructor(
    @InjectModel(HotelBooking.name)
    private readonly model: Model<HotelBookingDocument>,
    @Inject(ROOM_INVENTORY)
    private readonly inventory: RoomInventoryPort,
  ) {}

  /**
   * HTL-16 + HTL-18: book one or more rooms of one hotel as a single
   * Pending Payment reservation held for HOLD_MINUTES. All or nothing.
   */
  async createReservation(
    dto: CreateHotelBookingDto,
    userId: string,
  ): Promise<HotelBookingDocument> {
    const now = new Date();

    // 1. Input rules (no database)
    const stay = validateStay(dto.checkIn, dto.checkOut, now);
    assertNoDuplicateRooms(dto.rooms);

    // 2. Hotel and rooms (M4's data)
    if (!(await this.inventory.isHotelBookable(dto.hotelId))) {
      throw new NotFoundException(
        'Hotel not found or not available for booking',
      );
    }
    const roomIds = dto.rooms.map((r) => r.roomId);
    const rooms = await this.inventory.findRooms(dto.hotelId, roomIds);
    assertRoomsBookable(dto.rooms, rooms);
    validateGuests(dto.rooms, rooms);

    // 3. Room must be open (availability range, not blocked) for the whole stay
    const open = await Promise.all(
      rooms.map((r) =>
        this.inventory.isRoomOpenForRange(r.id, stay.checkIn, stay.checkOut),
      ),
    );
    const closed = rooms.filter((_, i) => !open[i]).map((r) => r.id);
    assertNoConflicts(closed);

    // 4. Quick check against existing reservations (gives a clear error early)
    assertNoConflicts(await this.findConflicts(roomIds, stay, now));

    // 5. Save the held reservation with a snapshot of each room
    const byId = new Map(rooms.map((r) => [r.id, r]));
    const doc = await this.model.create({
      userId: new Types.ObjectId(userId),
      hotelId: new Types.ObjectId(dto.hotelId),
      rooms: dto.rooms.map((sel) => {
        const room = byId.get(sel.roomId)!;
        return {
          roomId: new Types.ObjectId(room.id),
          name: room.name,
          type: room.type,
          maxOccupancy: room.maxOccupancy,
          pricePerNight: room.pricePerNight,
          adults: sel.adults,
          children: sel.children,
        };
      }),
      checkIn: stay.checkIn,
      checkOut: stay.checkOut,
      nights: stay.nights,
      totalPrice: computeTotal(stay.nights, rooms),
      status: BookingStatus.PENDING_PAYMENT,
      holdExpiresAt: holdExpiry(now),
    });

    // 6. Concurrency guard. Two requests can pass step 4 at the same moment and
    //    both save. Each one now looks only at reservations saved BEFORE it
    //    (smaller _id). The earliest always sees none and wins; the others see
    //    it, delete their own copy and fail. So the same room can never end up
    //    held by two reservations.
    const lost = await this.findConflicts(roomIds, stay, now, doc._id);
    if (lost.length > 0) {
      await this.model.deleteOne({ _id: doc._id });
      assertNoConflicts(lost); // throws 409
    }

    return doc;
  }

  // ---------------------------------------------------------------------------
  // HotelReservationReader: questions M4 (hotels) asks about reservations
  // ---------------------------------------------------------------------------

  /** HTL-05 / HTL-06: does a Confirmed or live-hold reservation overlap [from, to)? */
  async hasBlockingReservation(
    roomId: string,
    from: Date,
    to: Date,
  ): Promise<boolean> {
    const conflicts = await this.findConflicts(
      [roomId],
      { checkIn: from, checkOut: to },
      new Date(),
    );
    return conflicts.length > 0;
  }

  /**
   * HTL-06 (deletion): reservation history. Confirmed, Completed and Cancelled
   * always count (they were confirmed once). A Pending Payment hold counts only
   * while it is live. Expired holds never became bookings, so they are ignored.
   */
  async hasEverBeenReserved(roomId: string): Promise<boolean> {
    const rid = new Types.ObjectId(roomId);
    const confirmedBefore = await this.model
      .exists({
        'rooms.roomId': rid,
        status: {
          $in: [
            BookingStatus.CONFIRMED,
            BookingStatus.COMPLETED,
            BookingStatus.CANCELLED,
          ],
        },
      })
      .exec();
    if (confirmedBefore) return true;
    const liveHold = await this.model
      .exists({
        'rooms.roomId': rid,
        status: BookingStatus.PENDING_PAYMENT,
        holdExpiresAt: { $gt: new Date() },
      })
      .exec();
    return !!liveHold;
  }

  /** HTL-22: a hotel's reservations, newest first, PAGE_SIZE per page. */
  async findHotelReservations(
    hotelId: string,
    page = 1,
    status?: BookingStatus,
  ): Promise<Paginated<HotelReservationSummary>> {
    const filter: Record<string, any> = {
      hotelId: new Types.ObjectId(hotelId),
    };
    if (status) filter.status = status;
    const result = await paginate(this.model, filter, page, {
      sort: { createdAt: -1 },
      populate: { path: 'userId', select: 'name' },
    });
    return { ...result, data: result.data.map(toSummary) };
  }

  /** HTL-08: rooms of the hotel taken at some point in [from, to). */
  async findBookedRooms(
    hotelId: string,
    from: Date,
    to: Date,
  ): Promise<BookedRoomInfo[]> {
    const now = new Date();
    const found = await this.model
      .find({
        hotelId: new Types.ObjectId(hotelId),
        status: {
          $in: [BookingStatus.CONFIRMED, BookingStatus.PENDING_PAYMENT],
        },
        checkIn: { $lt: to },
        checkOut: { $gt: from },
      })
      .lean()
      .exec();
    return found
      .filter((r) => isBlocking(r, now))
      .flatMap((r) =>
        r.rooms.map((room) => ({
          roomId: room.roomId.toString(),
          reservationId: r._id.toString(),
          reference: r.reference,
          status: r.status,
          checkIn: r.checkIn,
          checkOut: r.checkOut,
        })),
      );
  }

  /** Room ids of `roomIds` already taken for the stay by a blocking reservation. */
  private async findConflicts(
    roomIds: string[],
    stay: Pick<Stay, 'checkIn' | 'checkOut'>,
    now: Date,
    beforeId?: Types.ObjectId,
  ): Promise<string[]> {
    const filter: Record<string, any> = {
      'rooms.roomId': { $in: roomIds.map((id) => new Types.ObjectId(id)) },
      status: { $in: [BookingStatus.CONFIRMED, BookingStatus.PENDING_PAYMENT] },
      checkIn: { $lt: stay.checkOut },
      checkOut: { $gt: stay.checkIn },
    };
    if (beforeId) filter._id = { $lt: beforeId };

    const found = await this.model.find(filter).lean().exec();
    const existing: ExistingReservation[] = found.map((r) => ({
      status: r.status,
      holdExpiresAt: r.holdExpiresAt,
      checkIn: r.checkIn,
      checkOut: r.checkOut,
      roomIds: r.rooms.map((x) => x.roomId.toString()),
    }));
    return findConflictingRoomIds(roomIds, stay, existing, now);
  }
}

/** Maps a (populated, lean) reservation to what a hotel moderator sees. */
function toSummary(r: any): HotelReservationSummary {
  const user =
    r.userId && typeof r.userId === 'object' && 'name' in r.userId
      ? r.userId
      : null;
  return {
    id: String(r._id),
    reference: r.reference,
    guest: { id: String(user?._id ?? ''), name: user?.name ?? 'Deleted user' },
    checkIn: r.checkIn,
    checkOut: r.checkOut,
    nights: r.nights,
    totalPrice: r.totalPrice,
    status: r.status,
    rooms: r.rooms.map((x: any) => ({
      roomId: String(x.roomId),
      name: x.name,
      type: x.type,
      adults: x.adults,
      children: x.children,
    })),
    createdAt: r.createdAt,
  };
}
