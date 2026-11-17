import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';

import {
  Hotel,
  HotelDocument,
} from './schemas/hotel.schema';

import {
  Room,
  RoomDocument,
} from './schemas/room.schema';

import {
  RoomAvailability,
  RoomAvailabilityDocument,
} from './schemas/room-availability.schema';

import type {
  BookableRoom,
  RoomInventoryPort,
} from '../hotel-bookings/rules/room-inventory.port';

@Injectable()
export class HotelRoomInventoryService
  implements RoomInventoryPort
{
  constructor(
    @InjectModel(Hotel.name)
    private readonly hotelModel: Model<HotelDocument>,

    @InjectModel(Room.name)
    private readonly roomModel: Model<RoomDocument>,

    @InjectModel(RoomAvailability.name)
    private readonly availabilityModel:
      Model<RoomAvailabilityDocument>,
  ) {}

  // =====================================
  // CHECK VALID MONGODB ID
  // =====================================

  private isValidId(id: string): boolean {
    return (
      /^[a-fA-F0-9]{24}$/.test(id) &&
      Types.ObjectId.isValid(id)
    );
  }

  // =====================================
  // M5: CHECK IF HOTEL IS BOOKABLE
  // =====================================

  async isHotelBookable(
    hotelId: string,
  ): Promise<boolean> {
    if (!this.isValidId(hotelId)) {
      return false;
    }

    const hotel = await this.hotelModel
      .findOne({
        _id: new Types.ObjectId(hotelId),
        isActive: true,
      })
      .exec();

    return hotel !== null;
  }

  // =====================================
  // M5: FIND ROOMS FOR BOOKING
  // =====================================

  async findRooms(
    hotelId: string,
    roomIds: string[],
  ): Promise<BookableRoom[]> {
    if (!this.isValidId(hotelId)) {
      return [];
    }

    if (!(await this.isHotelBookable(hotelId))) {
      return [];
    }

    const validRoomIds = roomIds.filter(
      (id) => this.isValidId(id),
    );

    if (validRoomIds.length === 0) {
      return [];
    }

    const rooms = await this.roomModel
      .find({
        hotelId: new Types.ObjectId(hotelId),
        _id: {
          $in: validRoomIds.map(
            (id) => new Types.ObjectId(id),
          ),
        },
      })
      .exec();

    return rooms.map((room) => ({
      id: room._id.toString(),
      hotelId: room.hotelId.toString(),
      name: room.name,
      type: room.type,
      maxOccupancy: room.maxOccupancy,
      pricePerNight: room.pricePerNight,
      isActive: room.isActive,
    }));
  }

  // =====================================
  // M5: CHECK ROOM AVAILABILITY
  // =====================================

  async isRoomOpenForRange(
    roomId: string,
    checkIn: Date,
    checkOut: Date,
  ): Promise<boolean> {
    if (!this.isValidId(roomId)) {
      return false;
    }

    // All dates must use UTC midnight.
    const isDateOnlyUtc = (date: Date): boolean =>
      date instanceof Date &&
      !Number.isNaN(date.getTime()) &&
      date.getUTCHours() === 0 &&
      date.getUTCMinutes() === 0 &&
      date.getUTCSeconds() === 0 &&
      date.getUTCMilliseconds() === 0;

    if (
      !isDateOnlyUtc(checkIn) ||
      !isDateOnlyUtc(checkOut) ||
      checkIn >= checkOut
    ) {
      return false;
    }

    // Room must exist and be active.
    const room = await this.roomModel
      .findOne({
        _id: new Types.ObjectId(roomId),
        isActive: true,
      })
      .exec();

    if (!room || !room.isActive) {
  return false;
}

    // Its hotel must also be active.
    const hotelBookable = await this.isHotelBookable(
      room.hotelId.toString(),
    );

    if (!hotelBookable) {
      return false;
    }

    // Retrieve availability ranges overlapping
    // the requested stay [checkIn, checkOut).
    const availability = await this.availabilityModel
      .find({
        roomId: room._id,
        startDate: { $lt: checkOut },
        endDate: { $gt: checkIn },
      })
      .sort({ startDate: 1 })
      .exec();

    // Any overlapping Blocked interval rejects
    // the entire booking.
    const hasBlockedRange = availability.some(
      (range) => range.status === 'Blocked',
    );

    if (hasBlockedRange) {
      return false;
    }

    // Verify that Available intervals cover
    // the entire requested stay, including
    // multiple adjacent availability ranges.
    const availableRanges = availability
      .filter((range) => range.status === 'Available')
      .sort(
        (a, b) =>
          a.startDate.getTime() -
          b.startDate.getTime(),
      );

    let coveredUntil = checkIn.getTime();
    const requestedEnd = checkOut.getTime();

    for (const range of availableRanges) {
      const rangeStart = range.startDate.getTime();
      const rangeEnd = range.endDate.getTime();

      // A gap means the stay is not fully covered.
      if (rangeStart > coveredUntil) {
        return false;
      }

      // Extend the currently covered interval.
      coveredUntil = Math.max(
        coveredUntil,
        rangeEnd,
      );

      if (coveredUntil >= requestedEnd) {
        return true;
      }
    }

    // Not enough available nights.
    return false;
  }
}
