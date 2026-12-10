import {
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import type { AuthUser } from '../auth/auth-user.interface';
import { assertEmailVerified } from '../auth/email-verification.util';
import { User, UserDocument } from '../users/schemas/user.schema';
import { BookingStatus, Role } from '../common/enums';
import { Paginated, paginate } from '../common/utils/paginate';
import { CreateHotelBookingDto } from './dto/create-hotel-booking.dto';
import { ListHotelBookingsQueryDto } from './dto/list-hotel-bookings-query.dto';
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
import {
  finishedStaysFilter,
  generateReference,
  groupFilter,
} from './rules/booking-lifecycle';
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
    @Optional()
    @InjectModel(User.name)
    private readonly userModel?: Model<UserDocument>,
  ) {}

  /**
   * HTL-16 + HTL-18: book one or more rooms of one hotel as a single
   * Pending Payment reservation held for HOLD_MINUTES. All or nothing.
   */
  async createReservation(
    dto: CreateHotelBookingDto,
    userId: string,
  ): Promise<HotelBookingDocument> {
    await assertEmailVerified(this.userModel, userId);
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
  // HTL-17: called by M6's payment webhook after the payment is verified
  // ---------------------------------------------------------------------------

  /**
   * Pending Payment -> Confirmed, once. Generates the unique booking reference
   * and ends the hold. Safe to call twice (webhooks retry): a reservation that
   * is no longer Pending Payment is returned unchanged, so the caller must
   * look at `.status` (an Expired result means the money needs refunding).
   * Returns null if the reservation does not exist.
   */
  async confirmBooking(bookingId: string): Promise<HotelBookingDocument | null> {
    if (!Types.ObjectId.isValid(bookingId)) return null;
    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        const confirmed = await this.model
          .findOneAndUpdate(
            { _id: bookingId, status: BookingStatus.PENDING_PAYMENT },
            {
              $set: {
                status: BookingStatus.CONFIRMED,
                reference: generateReference(),
                confirmedAt: new Date(),
              },
              $unset: { holdExpiresAt: 1 },
            },
            { new: true },
          )
          .exec();
        // The confirmation notification is sent by M6's payment webhook (GEN-01)
        return confirmed ?? (await this.model.findById(bookingId).exec());
      } catch (e: any) {
        // Duplicate reference (astronomically rare): try a new one
        if (e?.code === 11000 && attempt < 4) continue;
        throw e;
      }
    }
    return null;
  }

  // ---------------------------------------------------------------------------
  // HTL-20: the user's own reservations
  // ---------------------------------------------------------------------------

  /** Confirmed reservations whose check-out date has passed become Completed. */
  private async completeFinishedStays(now: Date, userId?: string) {
    const filter: Record<string, any> = finishedStaysFilter(now);
    if (userId) filter.userId = new Types.ObjectId(userId);
    await this.model
      .updateMany(filter, { $set: { status: BookingStatus.COMPLETED } })
      .exec();
  }

  /** hotelId -> {id, name, city, country}, read straight from the hotels collection. */
  private async hotelCards(hotelIds: unknown[]) {
    const ids = [...new Set(hotelIds.map(String))].map(
      (id) => new Types.ObjectId(id),
    );
    if (ids.length === 0) return new Map<string, any>();
    const hotels = await this.model.db
      .collection('hotels')
      .find({ _id: { $in: ids } })
      .project({ name: 1, city: 1, country: 1 })
      .toArray();
    return new Map(
      hotels.map((h) => [
        String(h._id),
        { id: String(h._id), name: h.name, city: h.city, country: h.country },
      ]),
    );
  }

  /** HTL-20: my reservations, optionally grouped, PAGE_SIZE per page. */
  async listMine(
    userId: string,
    query: ListHotelBookingsQueryDto,
  ): Promise<Paginated<any>> {
    const now = new Date();
    await this.completeFinishedStays(now, userId);
    const filter = {
      userId: new Types.ObjectId(userId),
      ...groupFilter(query.group, now),
    };
    const result = await paginate(this.model, filter, query.page, {
      sort: { checkIn: -1 },
    });
    const cards = await this.hotelCards(result.data.map((r: any) => r.hotelId));
    return {
      ...result,
      data: result.data.map((r: any) => ({
        ...r,
        hotel: cards.get(String(r.hotelId)) ?? null,
      })),
    };
  }

  /** HTL-20 / ACC-11: one reservation. Only its owner (or an admin) may open it. */
  async getOne(id: string, user: AuthUser): Promise<Record<string, any>> {
    if (!Types.ObjectId.isValid(id)) {
      throw new NotFoundException('Hotel reservation not found');
    }
    await this.completeFinishedStays(new Date());
    const doc = await this.model.findById(id).lean().exec();
    if (!doc) throw new NotFoundException('Hotel reservation not found');
    if (String(doc.userId) !== user.id && user.role !== Role.ADMIN) {
      throw new ForbiddenException('You can only view your own reservations');
    }
    const cards = await this.hotelCards([doc.hotelId]);
    // PAY-03: refund status on the reservation details (read from M6's refunds collection)
    const refund = await this.model.db
      .collection('refunds')
      .find({ bookingType: 'hotel', bookingId: doc._id })
      .sort({ createdAt: -1 })
      .limit(1)
      .next();
    return {
      ...doc,
      hotel: cards.get(String(doc.hotelId)) ?? null,
      refund: refund
        ? {
            id: String(refund._id),
            amount: refund.amount,
            currency: refund.currency,
            status: refund.status,
            createdAt: refund.createdAt,
          }
        : null,
    };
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