import {
  BadRequestException,
  ConflictException,
  Injectable,
  Inject,
  NotFoundException,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';

import { Hotel } from './schemas/hotel.schema';
import { Room } from './schemas/room.schema';
import { RoomAvailability } from './schemas/room-availability.schema';
import { HotelPolicy } from './schemas/hotel-policy.schema';
import { UploadsService, assertCanAttachImages } from '../uploads/uploads.service';
import { ImageUploadContext } from '../uploads/uploads.constants';
import { BookingStatus } from '../common/enums';
import { ReferenceService } from '../reference/reference.service';

import { CreateHotelDto } from './dto/create-hotel.dto';
import { UpdateHotelDto } from './dto/update-hotel.dto';
import { CreateRoomDto } from './dto/create-room.dto';
import { UpdateRoomDto } from './dto/update-room.dto';
import { CreateRoomAvailabilityDto } from './dto/create-room-availability.dto';
import { UpdateRoomAvailabilityDto } from './dto/update-room-availability.dto';
import { UpdateHotelPolicyDto } from './dto/update-hotel-policy.dto';

import type {
  HotelReservationReader,
} from '../hotel-bookings/rules/hotel-reservation-reader';

export const HOTEL_RESERVATION_READER =
  'HOTEL_RESERVATION_READER';

@Injectable()
export class HotelsService {
  constructor(
    @InjectModel(Hotel.name)
    private readonly hotelModel: Model<Hotel>,

    @InjectModel(Room.name)
    private readonly roomModel: Model<Room>,

    @InjectModel(RoomAvailability.name)
    private readonly availabilityModel: Model<RoomAvailability>,

    @InjectModel(HotelPolicy.name)
    private readonly policyModel: Model<HotelPolicy>,

    private readonly uploadsService: UploadsService,

    @Optional()
    @Inject(HOTEL_RESERVATION_READER)
    private readonly reservationReader?: HotelReservationReader,

    @Optional()
    private readonly reference?: ReferenceService,
  ) {}

  /**
   * HTL-01 / GEN-12: country and city come from the official lists (city within
   * that country) and are stored with their official spelling.
   */
  private async officialLocation(
    country: string | undefined,
    city: string | undefined,
    current?: { country?: string; city?: string },
  ): Promise<{ country?: string; city?: string; cityId?: string; countryCode?: string }> {
    if (!this.reference || (country === undefined && city === undefined)) return {};
    const countryName = country ?? current?.country ?? '';
    const cityName = city ?? current?.city ?? '';
    const officialCountry = await this.reference.requireCountry(countryName, 'country');
    const officialCity = await this.reference.requireCity(cityName, 'city', officialCountry.code);
    return {
      country: officialCountry.name,
      city: officialCity.name,
      cityId: officialCity.cityId,
      countryCode: officialCountry.code,
    };
  }

  // ==========================================
  // SHARED HELPERS
  // ==========================================

  private validateId(id: string): void {
    if (!/^[0-9a-fA-F]{24}$/.test(id)) {
      throw new BadRequestException(
        'Invalid MongoDB ObjectId',
      );
    }
  }

  private parseDate(date: string): Date {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      throw new BadRequestException(
        'Date must use YYYY-MM-DD format',
      );
    }

    const result = new Date(`${date}T00:00:00.000Z`);

    if (
      Number.isNaN(result.getTime()) ||
      result.toISOString().slice(0, 10) !== date
    ) {
      throw new BadRequestException('Invalid date');
    }

    return result;
  }

  private validateDateRange(
    startDate: Date,
    endDate: Date,
  ): void {
    if (startDate >= endDate) {
      throw new BadRequestException(
        'End date must be later than start date',
      );
    }
  }

  private getReservationReader(): HotelReservationReader {
    if (!this.reservationReader) {
      throw new ServiceUnavailableException(
        'Hotel booking integration is not configured yet',
      );
    }

    return this.reservationReader;
  }

  private async validatePhotos(photos?: string[]): Promise<void> {
    if (!photos || photos.length === 0) return;

    assertCanAttachImages(ImageUploadContext.HOTEL, 0, photos.length);

    const uploadPrefix = '/api/uploads/images/';
    for (const photo of photos) {
      if (photo.startsWith(uploadPrefix)) {
        await this.uploadsService.getImage(photo.slice(uploadPrefix.length));
        continue;
      }

      // Keep support for existing externally hosted hotel photos.
      try {
        const url = new URL(photo);
        if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error();
      } catch {
        throw new BadRequestException(
          'Hotel photos must be HTTP URLs or images returned by the upload service',
        );
      }
    }
  }

  private async getRoomOrThrow(
    hotelId: string,
    roomId: string,
  ) {
    this.validateId(hotelId);
    this.validateId(roomId);

    await this.getHotelById(hotelId);

    const room = await this.roomModel.findOne({
      _id: roomId,
      hotelId: new Types.ObjectId(hotelId),
    }).exec();

    if (!room) {
      throw new NotFoundException('Room not found');
    }

    return room;
  }

  // ==========================================
  // RESERVATION CONFLICT CHECKS
  // ==========================================

  private async assertNoReservationConflict(
    roomId: string,
    startDate: Date,
    endDate: Date,
  ): Promise<void> {
    const reader = this.getReservationReader();

    const conflict = await reader.hasBlockingReservation(
      roomId,
      startDate,
      endDate,
    );

    if (conflict) {
      throw new ConflictException(
        'This room has a conflicting Pending Payment or Confirmed reservation',
      );
    }
  }

  private async assertRoomNeverReserved(
    roomId: string,
  ): Promise<void> {
    const reader = this.getReservationReader();

    if (await reader.hasEverBeenReserved(roomId)) {
      throw new ConflictException(
        'A room with reservation history cannot be deleted',
      );
    }
  }

  private async assertNoActiveRoomReservations(
    roomId: string,
  ): Promise<void> {
    const reader = this.getReservationReader();

    // Start at midnight UTC today so reservations
    // that began earlier today are also checked.
    const startDate = new Date();
    startDate.setUTCHours(0, 0, 0, 0);

    const endDate = new Date(
      '9999-12-31T00:00:00.000Z',
    );

    const hasReservations =
      await reader.hasBlockingReservation(
        roomId,
        startDate,
        endDate,
      );

    if (hasReservations) {
      throw new ConflictException(
        'Room has active or upcoming reservations',
      );
    }
  }

  // ==========================================
  // HOTEL MANAGEMENT — HTL-01
  // ==========================================

  async createHotel(dto: CreateHotelDto) {
    await this.validatePhotos(dto.photos);
    const location = await this.officialLocation(dto.country, dto.city);
    const hotel = new this.hotelModel({
      ...dto,
      ...location,
      isActive: true,
    });

    return hotel.save();
  }

  async updateHotel(
    hotelId: string,
    dto: UpdateHotelDto,
  ) {
    this.validateId(hotelId);
    await this.validatePhotos(dto.photos);
    let location: Awaited<ReturnType<HotelsService['officialLocation']>> = {};
    if (dto.country !== undefined || dto.city !== undefined) {
      const current = await this.hotelModel.findById(hotelId).select('country city').lean().exec();
      if (!current) throw new NotFoundException('Hotel not found');
      location = await this.officialLocation(dto.country, dto.city, current);
    }

    const updatedHotel = await this.hotelModel
      .findByIdAndUpdate(
        hotelId,
        { $set: { ...dto, ...location } },
        {
          new: true,
          runValidators: true,
        },
      )
      .exec();

    if (!updatedHotel) {
      throw new NotFoundException('Hotel not found');
    }

    return updatedHotel;
  }

  // ==========================================
  // HOTEL DETAILS — HTL-02
  // ==========================================

  async getHotelById(hotelId: string) {
    this.validateId(hotelId);

    const hotel = await this.hotelModel
      .findById(hotelId)
      .exec();

    if (!hotel) {
      throw new NotFoundException('Hotel not found');
    }

    return hotel;
  }

  async getHotelDetails(hotelId: string) {
    const hotel = await this.getHotelById(hotelId);

    const [rooms, policies] = await Promise.all([
      this.roomModel.find({
        hotelId: hotel._id,
        isActive: true,
      }).exec(),

      this.policyModel.findOne({
        hotelId: hotel._id,
      }).exec(),
    ]);

    return {
      hotel,
      rooms,
      policies,
    };
  }

  // ==========================================
  // ROOM MANAGEMENT — HTL-03
  // ==========================================

  async createRoom(
    hotelId: string,
    dto: CreateRoomDto,
  ) {
    const hotel = await this.getHotelById(hotelId);

    const existingRoom = await this.roomModel.findOne({
      hotelId: hotel._id,
      name: dto.name,
    }).exec();

    if (existingRoom) {
      throw new ConflictException(
        'A room with this name already exists in the hotel',
      );
    }

    try {
      const room = new this.roomModel({
        hotelId: hotel._id,
        ...dto,
        isActive: true,
      });

      return await room.save();
    } catch (error: unknown) {
      if (
        error &&
        typeof error === 'object' &&
        'code' in error &&
        error.code === 11000
      ) {
        throw new ConflictException(
          'Room name must be unique within the hotel',
        );
      }

      throw error;
    }
  }

  async getHotelRooms(hotelId: string) {
    await this.getHotelById(hotelId);

    return this.roomModel.find({
      hotelId: new Types.ObjectId(hotelId),
    }).exec();
  }

  // ==========================================
  // EDIT ROOM — HTL-05
  // ==========================================

  async updateRoom(
    hotelId: string,
    roomId: string,
    dto: UpdateRoomDto,
  ) {
    const room = await this.getRoomOrThrow(
      hotelId,
      roomId,
    );

    // Prevent duplicate room names within the same hotel.
    if (
      dto.name !== undefined &&
      dto.name !== room.name
    ) {
      const existingRoom = await this.roomModel
        .findOne({
          hotelId: room.hotelId,
          name: dto.name,
          _id: { $ne: room._id },
        })
        .exec();

      if (existingRoom) {
        throw new ConflictException(
          'A room with this name already exists in the hotel',
        );
      }
    }

    // Preserve reservations when occupancy/beds change.
    // Price updates do not modify existing booking snapshots.
    if (
      dto.maxOccupancy !== undefined ||
      dto.numberOfBeds !== undefined
    ) {
      await this.assertNoActiveRoomReservations(roomId);
    }

    try {
      const updated = await this.roomModel
        .findByIdAndUpdate(
          room._id,
          { $set: dto },
          {
            new: true,
            runValidators: true,
          },
        )
        .exec();

      if (!updated) {
        throw new NotFoundException('Room not found');
      }

      return updated;
    } catch (error: unknown) {
      if (
        error &&
        typeof error === 'object' &&
        'code' in error &&
        error.code === 11000
      ) {
        throw new ConflictException(
          'Room name must be unique within the hotel',
        );
      }

      throw error;
    }
  }

  // ==========================================
  // DEACTIVATE ROOM — HTL-06
  // ==========================================

  async deactivateRoom(
    hotelId: string,
    roomId: string,
  ) {
    const room = await this.getRoomOrThrow(
      hotelId,
      roomId,
    );

    await this.assertNoActiveRoomReservations(roomId);

    room.isActive = false;

    return room.save();
  }

  async reactivateRoom(
    hotelId: string,
    roomId: string,
  ) {
    const room = await this.getRoomOrThrow(
      hotelId,
      roomId,
    );

    room.isActive = true;

    return room.save();
  }

  // ==========================================
  // DELETE ROOM — HTL-06
  // ==========================================

  async deleteRoom(
    hotelId: string,
    roomId: string,
  ) {
    const room = await this.getRoomOrThrow(
      hotelId,
      roomId,
    );

    await this.assertRoomNeverReserved(roomId);

    await this.availabilityModel.deleteMany({
      roomId: room._id,
    });

    await this.roomModel.deleteOne({
      _id: room._id,
    });

    return {
      message: 'Room deleted successfully',
    };
  }

  // ==========================================
  // CREATE AVAILABILITY — HTL-04 / HTL-06
  // ==========================================

  async createRoomAvailability(
    hotelId: string,
    roomId: string,
    dto: CreateRoomAvailabilityDto,
  ) {
    const room = await this.getRoomOrThrow(
      hotelId,
      roomId,
    );

    if (!room.isActive) {
      throw new ConflictException(
        'Cannot modify availability of an inactive room',
      );
    }

    const startDate = this.parseDate(dto.startDate);
    const endDate = this.parseDate(dto.endDate);

    this.validateDateRange(startDate, endDate);

    const existingRange = await this.availabilityModel
      .findOne({
        roomId: room._id,
        startDate: { $lt: endDate },
        endDate: { $gt: startDate },
      })
      .exec();

    if (existingRange) {
      throw new ConflictException(
        'Availability dates overlap an existing range',
      );
    }

    if (dto.status === 'Blocked') {
      await this.assertNoReservationConflict(
        roomId,
        startDate,
        endDate,
      );
    }

    const availability = new this.availabilityModel({
      roomId: room._id,
      startDate,
      endDate,
      status: dto.status,
    });

    return availability.save();
  }

  // ==========================================
  // UPDATE AVAILABILITY — HTL-05 / HTL-06
  // ==========================================

  async updateRoomAvailability(
    hotelId: string,
    roomId: string,
    availabilityId: string,
    dto: UpdateRoomAvailabilityDto,
  ) {
    const room = await this.getRoomOrThrow(
      hotelId,
      roomId,
    );

    if (!room.isActive) {
      throw new ConflictException(
        'Cannot modify availability of an inactive room',
      );
    }

    this.validateId(availabilityId);

    const availability = await this.availabilityModel
      .findOne({
        _id: availabilityId,
        roomId: room._id,
      })
      .exec();

    if (!availability) {
      throw new NotFoundException(
        'Availability record not found',
      );
    }

    const startDate = dto.startDate
      ? this.parseDate(dto.startDate)
      : availability.startDate;

    const endDate = dto.endDate
      ? this.parseDate(dto.endDate)
      : availability.endDate;

    const status = dto.status ?? availability.status;

    this.validateDateRange(startDate, endDate);

    const overlap = await this.availabilityModel
      .findOne({
        _id: { $ne: availability._id },
        roomId: room._id,
        startDate: { $lt: endDate },
        endDate: { $gt: startDate },
      })
      .exec();

    if (overlap) {
      throw new ConflictException(
        'Updated dates overlap another availability range',
      );
    }

    // Protect bookings if available dates are removed,
    // shortened, moved, or changed to Blocked.
    const removesAvailability =
      availability.status === 'Available' &&
      (
        status !== 'Available' ||
        startDate.getTime() !== availability.startDate.getTime() ||
        endDate.getTime() !== availability.endDate.getTime()
      );

    if (removesAvailability || status === 'Blocked') {
      await this.assertNoReservationConflict(
        roomId,
        availability.startDate < startDate
          ? availability.startDate
          : startDate,
        availability.endDate > endDate
          ? availability.endDate
          : endDate,
      );
    }

    availability.startDate = startDate;
    availability.endDate = endDate;
    availability.status = status;

    return availability.save();
  }

  // ==========================================
  // DELETE AVAILABILITY — HTL-05 / HTL-06
  // ==========================================

  async deleteRoomAvailability(
    hotelId: string,
    roomId: string,
    availabilityId: string,
  ) {
    const room = await this.getRoomOrThrow(
      hotelId,
      roomId,
    );

    this.validateId(availabilityId);

    const availability = await this.availabilityModel
      .findOne({
        _id: availabilityId,
        roomId: room._id,
      })
      .exec();

    if (!availability) {
      throw new NotFoundException(
        'Availability record not found',
      );
    }

    if (availability.status === 'Available') {
      await this.assertNoReservationConflict(
        roomId,
        availability.startDate,
        availability.endDate,
      );
    }

    await availability.deleteOne();

    return {
      message: 'Availability record deleted successfully',
    };
  }

  // ==========================================
  // VIEW HOTEL AVAILABILITY — HTL-08
  // ==========================================

  /**
   * HTL-08: each room's status for a date range (end exclusive), day by day,
   * merged into periods: Available, Booked (with the reservation reference),
   * Blocked, or Not available (no bookable range). Includes inactive rooms.
   */
  async getRoomStatus(hotelId: string, start: string, end: string) {
    await this.getHotelById(hotelId);
    const startDate = this.parseDate(start);
    const endDate = this.parseDate(end);
    this.validateDateRange(startDate, endDate);
    const DAY = 24 * 60 * 60 * 1000;
    const dayCount = Math.round((endDate.getTime() - startDate.getTime()) / DAY);
    if (dayCount > 366) {
      throw new BadRequestException('Choose a date range of at most 366 days');
    }

    const rooms = await this.roomModel
      .find({ hotelId: new Types.ObjectId(hotelId) })
      .sort({ name: 1 })
      .lean()
      .exec();
    const [ranges, booked] = await Promise.all([
      this.availabilityModel
        .find({
          roomId: { $in: rooms.map((r) => r._id) },
          startDate: { $lt: endDate },
          endDate: { $gt: startDate },
        })
        .lean()
        .exec(),
      this.getReservationReader().findBookedRooms(hotelId, startDate, endDate),
    ]);
    const iso = (d: Date) => d.toISOString().slice(0, 10);

    return {
      start,
      end,
      rooms: rooms.map((room) => {
        const roomId = String(room._id);
        const roomRanges = ranges.filter((r) => String(r.roomId) === roomId);
        const roomBookings = booked.filter((b) => b.roomId === roomId);
        type Period = {
          from: string;
          to: string;
          status: 'Available' | 'Booked' | 'Blocked' | 'Not available';
          reference?: string;
          reservationStatus?: BookingStatus;
        };
        const periods: Period[] = [];
        for (let i = 0; i < dayCount; i++) {
          const day = new Date(startDate.getTime() + i * DAY);
          const next = new Date(day.getTime() + DAY);
          const covers = (from: Date, to: Date) =>
            new Date(from) <= day && new Date(to) > day;
          const booking = roomBookings.find((b) => covers(b.checkIn, b.checkOut));
          const range = (status: string) =>
            roomRanges.some((r) => r.status === status && covers(r.startDate, r.endDate));
          const current: Period = booking
            ? {
                from: iso(day),
                to: iso(next),
                status: 'Booked',
                ...(booking.reference ? { reference: booking.reference } : {}),
                reservationStatus: booking.status,
              }
            : {
                from: iso(day),
                to: iso(next),
                status: range('Blocked')
                  ? 'Blocked'
                  : range('Available')
                    ? 'Available'
                    : 'Not available',
              };
          const last = periods[periods.length - 1];
          if (
            last &&
            last.status === current.status &&
            last.reference === current.reference &&
            last.reservationStatus === current.reservationStatus
          ) {
            last.to = current.to;
          } else {
            periods.push(current);
          }
        }
        return {
          roomId,
          roomName: room.name,
          type: room.type,
          isActive: room.isActive,
          periods,
        };
      }),
    };
  }

  async getHotelAvailability(
    hotelId: string,
    start: string,
    end: string,
  ) {
    const hotel = await this.getHotelById(hotelId);

    if (!hotel.isActive) {
      throw new NotFoundException('Hotel not found');
    }

    const startDate = this.parseDate(start);
    const endDate = this.parseDate(end);

    this.validateDateRange(startDate, endDate);

    const rooms = await this.roomModel.find({
      hotelId: new Types.ObjectId(hotelId),
      isActive: true,
    }).exec();

    const bookedRooms = await this.getReservationReader()
      .findBookedRooms(hotelId, startDate, endDate);

    return Promise.all(
      rooms.map(async (room) => {
        const ranges = await this.availabilityModel
          .find({
            roomId: room._id,
            startDate: { $lt: endDate },
            endDate: { $gt: startDate },
          })
          .sort({ startDate: 1 })
          .exec();

        // Public endpoint: return booking time windows and status only.
        // Do not expose reservation IDs or references to guests.
        const bookings = bookedRooms
          .filter(
            (booking) =>
              booking.roomId === room._id.toString(),
          )
          .map((booking) => ({
            status: booking.status,
            checkIn: booking.checkIn,
            checkOut: booking.checkOut,
          }));

        return {
          roomId: room._id,
          roomName: room.name,
          isActive: room.isActive,
          availabilityRanges: ranges,
          reservations: bookings,
        };
      }),
    );
  }

  // ==========================================
  // HOTEL POLICIES — HTL-09 / HTL-10
  // ==========================================

  async updateHotelPolicy(
    hotelId: string,
    dto: UpdateHotelPolicyDto,
  ) {
    const hotel = await this.getHotelById(hotelId);

    if (dto.cancellationTiers) {
      const days = dto.cancellationTiers.map(
        (tier) => tier.daysBefore,
      );

      if (new Set(days).size !== days.length) {
        throw new BadRequestException(
          'Cancellation thresholds must be unique',
        );
      }
    }

    const existingPolicy = await this.policyModel
      .findOne({ hotelId: hotel._id })
      .exec();

    if (!existingPolicy) {
      if (!dto.checkInTime || !dto.checkOutTime) {
        throw new BadRequestException(
          'Check-in and check-out times are required when creating a policy',
        );
      }
    }

    const policy = await this.policyModel
      .findOneAndUpdate(
        { hotelId: hotel._id },
        {
          $set: dto,
          $setOnInsert: {
            hotelId: hotel._id,
          },
        },
        {
          new: true,
          upsert: true,
          runValidators: true,
          setDefaultsOnInsert: true,
        },
      )
      .exec();

    return policy;
  }

  async getHotelPolicy(hotelId: string) {
    const hotel = await this.getHotelById(hotelId);

    const policy = await this.policyModel
      .findOne({
        hotelId: hotel._id,
      })
      .exec();

    if (!policy) {
      throw new NotFoundException(
        'Hotel policy not found',
      );
    }

    return policy;
  }

  // ==========================================
  // HOTEL RESERVATIONS — HTL-22
  // ==========================================

  async getHotelReservations(
    hotelId: string,
    page = 1,
    status?: BookingStatus,
  ) {
    await this.getHotelById(hotelId);

    const reader = this.getReservationReader();

    return reader.findHotelReservations(hotelId, page, status);
  }

  // ==========================================
  // PROVIDER STATUS — ACC-15
  // ==========================================

  async deactivateHotel(hotelId: string) {
    const hotel = await this.getHotelById(hotelId);

    hotel.isActive = false;

    return hotel.save();
  }

  async reactivateHotel(hotelId: string) {
    const hotel = await this.getHotelById(hotelId);

    hotel.isActive = true;

    return hotel.save();
  }
}
