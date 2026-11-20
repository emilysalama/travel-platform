
import { describe, it, expect, jest, beforeEach } from '@jest/globals';
import { Test, TestingModule } from '@nestjs/testing';
import { getModelToken } from '@nestjs/mongoose';
import { Types } from 'mongoose';

import { HotelRoomInventoryService } from './hotel-room-inventory.service';

import { Hotel } from './schemas/hotel.schema';
import { Room } from './schemas/room.schema';
import { RoomAvailability } from './schemas/room-availability.schema';

describe('HotelRoomInventoryService', () => {
  let service: HotelRoomInventoryService;

  const hotelId = '507f1f77bcf86cd799439011';
  const roomId = '507f1f77bcf86cd799439021';
  const otherRoomId = '507f1f77bcf86cd799439022';

  const date = (value: string): Date =>
    new Date(`${value}T00:00:00.000Z`);

  const mockHotel = {
    _id: new Types.ObjectId(hotelId),
    name: 'Test Hotel',
    isActive: true,
  };

  const mockRoom = {
    _id: new Types.ObjectId(roomId),
    hotelId: new Types.ObjectId(hotelId),
    name: 'Deluxe Room',
    type: 'Deluxe',
    maxOccupancy: 2,
    pricePerNight: 1500,
    isActive: true,
  };

  const available = (start: string, end: string) => ({
    roomId: new Types.ObjectId(roomId),
    startDate: date(start),
    endDate: date(end),
    status: 'Available' as const,
  });

  const blocked = (start: string, end: string) => ({
    roomId: new Types.ObjectId(roomId),
    startDate: date(start),
    endDate: date(end),
    status: 'Blocked' as const,
  });

  let hotelModel: {
    findOne: jest.Mock;
  };

  let roomModel: {
    find: jest.Mock;
    findOne: jest.Mock;
  };

  let availabilityModel: {
    find: jest.Mock;
  };

  // =====================================
  // MOCK HELPERS
  // =====================================

  const mockHotelResult = (hotel: unknown) => {
    hotelModel.findOne.mockReturnValue({
      exec: jest
        .fn<() => Promise<unknown>>()
        .mockResolvedValue(hotel),
    });
  };

  const mockRoomResult = (room: unknown) => {
    roomModel.findOne.mockReturnValue({
      exec: jest
        .fn<() => Promise<unknown>>()
        .mockResolvedValue(room),
    });
  };

  const mockRoomsResult = (rooms: unknown[]) => {
    roomModel.find.mockReturnValue({
      exec: jest
        .fn<() => Promise<unknown[]>>()
        .mockResolvedValue(rooms),
    });
  };

  const mockAvailabilityResult = (ranges: unknown[]) => {
    availabilityModel.find.mockReturnValue({
      sort: jest.fn().mockReturnValue({
        exec: jest
          .fn<() => Promise<unknown[]>>()
          .mockResolvedValue(ranges),
      }),
    });
  };

  // =====================================
  // TEST SETUP
  // =====================================

  beforeEach(async () => {
    hotelModel = {
      findOne: jest.fn(),
    };

    roomModel = {
      find: jest.fn(),
      findOne: jest.fn(),
    };

    availabilityModel = {
      find: jest.fn(),
    };

    const module: TestingModule =
      await Test.createTestingModule({
        providers: [
          HotelRoomInventoryService,
          {
            provide: getModelToken(Hotel.name),
            useValue: hotelModel,
          },
          {
            provide: getModelToken(Room.name),
            useValue: roomModel,
          },
          {
            provide: getModelToken(RoomAvailability.name),
            useValue: availabilityModel,
          },
        ],
      }).compile();

    service = module.get<HotelRoomInventoryService>(
      HotelRoomInventoryService,
    );

    mockHotelResult(mockHotel);
    mockRoomResult(mockRoom);
    mockRoomsResult([mockRoom]);
    mockAvailabilityResult([]);
  });

  // =====================================
  // ACC-15: HOTEL BOOKABILITY
  // =====================================

  describe('isHotelBookable', () => {
    it('returns true for an active hotel', async () => {
      const result = await service.isHotelBookable(hotelId);

      expect(result).toBe(true);

      expect(hotelModel.findOne).toHaveBeenCalledWith({
        _id: new Types.ObjectId(hotelId),
        isActive: true,
      });
    });

    it('returns false when the hotel is inactive or missing', async () => {
      mockHotelResult(null);

      const result = await service.isHotelBookable(hotelId);

      expect(result).toBe(false);
    });

    it('returns false for an invalid hotel ID', async () => {
      const result =
        await service.isHotelBookable('invalid-id');

      expect(result).toBe(false);
      expect(hotelModel.findOne).not.toHaveBeenCalled();
    });
  });

  // =====================================
  // HTL-03: FIND BOOKABLE ROOMS
  // =====================================

  describe('findRooms', () => {
    it('returns the requested room details', async () => {
      const result = await service.findRooms(
        hotelId,
        [roomId],
      );

      expect(result).toEqual([
        {
          id: roomId,
          hotelId,
          name: 'Deluxe Room',
          type: 'Deluxe',
          maxOccupancy: 2,
          pricePerNight: 1500,
          isActive: true,
        },
      ]);
    });

    it('restricts the query to the specified hotel and room IDs', async () => {
      await service.findRooms(hotelId, [
        roomId,
        otherRoomId,
      ]);

      expect(roomModel.find).toHaveBeenCalledWith({
        hotelId: new Types.ObjectId(hotelId),
        _id: {
          $in: [
            new Types.ObjectId(roomId),
            new Types.ObjectId(otherRoomId),
          ],
        },
      });
    });

    it('returns an empty array for an inactive hotel', async () => {
      mockHotelResult(null);

      const result = await service.findRooms(
        hotelId,
        [roomId],
      );

      expect(result).toEqual([]);
      expect(roomModel.find).not.toHaveBeenCalled();
    });

    it('returns an empty array for invalid room IDs', async () => {
      const result = await service.findRooms(
        hotelId,
        ['not-an-object-id'],
      );

      expect(result).toEqual([]);
      expect(roomModel.find).not.toHaveBeenCalled();
    });

    it('returns an empty array for an invalid hotel ID', async () => {
      const result = await service.findRooms(
        'invalid-hotel',
        [roomId],
      );

      expect(result).toEqual([]);
    });
  });

  // =====================================
  // HTL-04: ROOM AVAILABILITY
  // =====================================

  describe('isRoomOpenForRange', () => {
    it('returns true when one Available range covers the stay', async () => {
      mockAvailabilityResult([
        available('2026-12-01', '2026-12-10'),
      ]);

      const result = await service.isRoomOpenForRange(
        roomId,
        date('2026-12-03'),
        date('2026-12-07'),
      );

      expect(result).toBe(true);
    });

    it('returns true for adjacent Available ranges covering the whole stay', async () => {
      mockAvailabilityResult([
        available('2026-12-01', '2026-12-03'),
        available('2026-12-03', '2026-12-05'),
      ]);

      const result = await service.isRoomOpenForRange(
        roomId,
        date('2026-12-01'),
        date('2026-12-05'),
      );

      expect(result).toBe(true);
    });

    it('returns false when a Blocked range overlaps the stay', async () => {
      mockAvailabilityResult([
        available('2026-12-01', '2026-12-05'),
        blocked('2026-12-03', '2026-12-04'),
      ]);

      const result = await service.isRoomOpenForRange(
        roomId,
        date('2026-12-01'),
        date('2026-12-05'),
      );

      expect(result).toBe(false);
    });

    it('returns false when a gap exists between Available ranges', async () => {
      mockAvailabilityResult([
        available('2026-12-01', '2026-12-02'),
        available('2026-12-03', '2026-12-05'),
      ]);

      const result = await service.isRoomOpenForRange(
        roomId,
        date('2026-12-01'),
        date('2026-12-05'),
      );

      expect(result).toBe(false);
    });

    it('returns false when there are no availability ranges', async () => {
      mockAvailabilityResult([]);

      const result = await service.isRoomOpenForRange(
        roomId,
        date('2026-12-01'),
        date('2026-12-05'),
      );

      expect(result).toBe(false);
    });

    it('returns false when the room is inactive', async () => {
      mockRoomResult({
        ...mockRoom,
        isActive: false,
      });

      const result = await service.isRoomOpenForRange(
        roomId,
        date('2026-12-01'),
        date('2026-12-05'),
      );

      expect(result).toBe(false);

      expect(
        availabilityModel.find,
      ).not.toHaveBeenCalled();
    });

    it('returns false when the hotel is inactive', async () => {
      mockHotelResult(null);

      const result = await service.isRoomOpenForRange(
        roomId,
        date('2026-12-01'),
        date('2026-12-05'),
      );

      expect(result).toBe(false);

      expect(
        availabilityModel.find,
      ).not.toHaveBeenCalled();
    });

    it('returns false for an invalid room ID', async () => {
      const result = await service.isRoomOpenForRange(
        'invalid-room',
        date('2026-12-01'),
        date('2026-12-05'),
      );

      expect(result).toBe(false);
      expect(roomModel.findOne).not.toHaveBeenCalled();
    });

    it('returns false when check-in equals check-out', async () => {
      const result = await service.isRoomOpenForRange(
        roomId,
        date('2026-12-01'),
        date('2026-12-01'),
      );

      expect(result).toBe(false);
    });

    it('returns false when check-out is before check-in', async () => {
      const result = await service.isRoomOpenForRange(
        roomId,
        date('2026-12-05'),
        date('2026-12-01'),
      );

      expect(result).toBe(false);
    });

    it('returns false for dates containing a time component', async () => {
      const result = await service.isRoomOpenForRange(
        roomId,
        new Date('2026-12-01T14:30:00.000Z'),
        date('2026-12-05'),
      );

      expect(result).toBe(false);
    });
  });
});
