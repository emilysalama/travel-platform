import type { BookingStatus } from '../../common/enums';
import type { Paginated } from '../../common/utils/paginate';

/**
 * What M4 (hotels) may ask M5 (hotel bookings) about reservations.
 * Implemented by HotelBookingsService. Import it with `import type`, so there
 * is no runtime dependency between the two modules.
 *
 * Date arguments are date-only UTC values and ranges are half-open:
 * [from, to), so back-to-back stays never overlap.
 */
export interface HotelReservationReader {
  /**
   * True if a Confirmed reservation, or a Pending Payment one whose hold has
   * not expired, overlaps [from, to) for this room.
   * Used by HTL-05 / HTL-06 (block, deactivate, remove availability).
   */
  hasBlockingReservation(
    roomId: string,
    from: Date,
    to: Date,
  ): Promise<boolean>;

  /**
   * True if the room has reservation history: any Confirmed, Completed or
   * Cancelled reservation, or a Pending Payment one with a live hold.
   * Expired holds (never confirmed) are ignored. Used by HTL-06 (deletion).
   */
  hasEverBeenReserved(roomId: string): Promise<boolean>;

  /** HTL-22: reservations of one hotel, newest first, PAGE_SIZE per page. */
  findHotelReservations(
    hotelId: string,
    page?: number,
    status?: BookingStatus,
  ): Promise<Paginated<HotelReservationSummary>>;

  /**
   * HTL-08: rooms of the hotel that are taken (Confirmed, or live Pending
   * Payment) at some point in [from, to). One entry per room per reservation.
   */
  findBookedRooms(
    hotelId: string,
    from: Date,
    to: Date,
  ): Promise<BookedRoomInfo[]>;
}

export interface HotelReservationSummary {
  id: string;
  /** Set once confirmed; absent while Pending Payment. */
  reference?: string;
  guest: { id: string; name: string };
  checkIn: Date;
  checkOut: Date;
  nights: number;
  totalPrice: number;
  status: BookingStatus;
  rooms: {
    roomId: string;
    name: string;
    type: string;
    adults: number;
    children: number[];
  }[];
  createdAt: Date;
}

export interface BookedRoomInfo {
  roomId: string;
  reservationId: string;
  /** Absent while the reservation is only a Pending Payment hold. */
  reference?: string;
  status: BookingStatus;
  checkIn: Date;
  checkOut: Date;
}
