/**
 * What M5 (bookings) needs from M4 (hotels/rooms).
 * M4 implements this on top of their schemas; M5 codes against it, so nothing
 * here depends on how availability is stored.
 */
export interface BookableRoom {
  id: string;
  hotelId: string;
  name: string;
  type: string;
  maxOccupancy: number;
  pricePerNight: number;
  isActive: boolean;
}

export interface RoomInventoryPort {
  /** False if the hotel is missing or deactivated (ACC-15). */
  isHotelBookable(hotelId: string): Promise<boolean>;

  /** Rooms of that hotel matching the ids. Missing ids are simply absent. */
  findRooms(hotelId: string, roomIds: string[]): Promise<BookableRoom[]>;

  /**
   * True if the whole stay [checkIn, checkOut) lies inside the room's
   * availability ranges (HTL-04) and does not touch a blocked range (HTL-06).
   * Reservations are NOT checked here; that is M5's job.
   */
  isRoomOpenForRange(
    roomId: string,
    checkIn: Date,
    checkOut: Date,
  ): Promise<boolean>;
}

export const ROOM_INVENTORY = Symbol('ROOM_INVENTORY');
