
import {
  BadRequestException,
  NotFoundException,
  ConflictException,
  ServiceUnavailableException,
} from '@nestjs/common';

import {
  describe,
  it,
  expect,
  jest,
  beforeEach,
} from '@jest/globals';

import { Types } from 'mongoose';
import { HotelsService } from './hotels.service';
import { RoomAvailabilityStatus } from './dto/create-room-availability.dto';

describe('HotelsService', () => {
  let service: HotelsService;
  let uploadsService: { getImage: (...args: any[]) => any };

  const hotelId = '507f1f77bcf86cd799439011';
  const roomId = '507f191e810c19729de860ea';
  const availabilityId = '507f191e810c19729de860eb';

  const hotel = {
    _id: new Types.ObjectId(hotelId),
    name: 'Test Hotel',
    city: 'Cairo',
    country: 'Egypt',
    isActive: true,
  };

  const room = {
    _id: new Types.ObjectId(roomId),
    hotelId: hotel._id,
    name: 'Deluxe Room 101',
    type: 'Deluxe',
    numberOfBeds: 2,
    maxOccupancy: 3,
    pricePerNight: 1500,
    isActive: true,
  };

  const roomDto = {
    name: 'Deluxe Room 101',
    type: 'Deluxe',
    numberOfBeds: 2,
    maxOccupancy: 3,
    pricePerNight: 1500,
  };

  const availabilityDto = {
    startDate: '2026-12-01',
    endDate: '2026-12-10',
    status: RoomAvailabilityStatus.AVAILABLE,
  };

  const policyDto = {
    checkInTime: '14:00',
    checkOutTime: '12:00',
    cancellationTiers: [
      { daysBefore: 7, refundPercentage: 100 },
      { daysBefore: 3, refundPercentage: 50 },
      { daysBefore: 0, refundPercentage: 0 },
    ],
  };

  // =====================================
  // MOCK HOTEL MODEL
  // =====================================

  const mockHotelSave = jest.fn<() => Promise<unknown>>();

  class MockHotelModel {
    static findById = jest.fn<(...args: any[]) => any>();

    static findByIdAndUpdate =
      jest.fn<(...args: any[]) => any>();

    constructor(
      public readonly data: Record<string, unknown>,
    ) {}

    save() {
      return mockHotelSave();
    }
  }

  // =====================================
  // MOCK ROOM MODEL
  // =====================================

  const mockRoomSave = jest.fn<() => Promise<unknown>>();

  class MockRoomModel {
    static findOne = jest.fn<(...args: any[]) => any>();
    static find = jest.fn<(...args: any[]) => any>();

    static findByIdAndUpdate =
      jest.fn<(...args: any[]) => any>();

    constructor(
      public readonly data: Record<string, unknown>,
    ) {}

    save() {
      return mockRoomSave();
    }
  }

  // =====================================
  // MOCK AVAILABILITY MODEL
  // =====================================

  const mockAvailabilitySave =
    jest.fn<() => Promise<unknown>>();

  class MockAvailabilityModel {
    static findOne = jest.fn<(...args: any[]) => any>();

    constructor(
      public readonly data: Record<string, unknown>,
    ) {}

    save() {
      return mockAvailabilitySave();
    }
  }

  // =====================================
  // MOCK POLICY MODEL
  // =====================================

  const policyModel = {
    findOne: jest.fn<(...args: any[]) => any>(),

    findOneAndUpdate:
      jest.fn<(...args: any[]) => any>(),
  };

  // Simulate a Mongoose query
  const queryResult = (value: unknown) => ({
    exec: async () => value,
  });

  // =====================================
  // SETUP
  // =====================================

  beforeEach(() => {
    jest.resetAllMocks();
    uploadsService = { getImage: jest.fn() };

    service = new HotelsService(
      MockHotelModel as any,
      MockRoomModel as any,
      MockAvailabilityModel as any,
      policyModel as any,
      uploadsService as any,
    );

    MockHotelModel.findById.mockReturnValue(
      queryResult(hotel),
    );

    MockRoomModel.findOne.mockReturnValue(
      queryResult(room),
    );
  });

  // =====================================
  // HTL-01: CREATE HOTEL
  // =====================================

  describe('createHotel', () => {
    it('creates a new active hotel', async () => {
      const dto = {
        name: 'New Hotel',
        address: 'Nile Street',
        city: 'Cairo',
        country: 'Egypt',
        starClass: 5,
      };

      const savedHotel = {
        ...dto,
        isActive: true,
      };

      mockHotelSave.mockResolvedValue(savedHotel);

      const result = await service.createHotel(dto);

      expect(result).toEqual(savedHotel);
      expect(mockHotelSave).toHaveBeenCalledTimes(1);
    });

    it('accepts stored hotel photo URLs returned by the upload service', async () => {
      const photoUrl = '/api/uploads/images/123e4567-e89b-42d3-a456-426614174000.jpg';
      const dto = {
        name: 'New Hotel',
        address: 'Nile Street',
        city: 'Cairo',
        country: 'Egypt',
        starClass: 5,
        photos: [photoUrl],
      };
      mockHotelSave.mockResolvedValue({ ...dto, isActive: true });

      const result = await service.createHotel(dto);

      expect(uploadsService.getImage).toHaveBeenCalledWith(
        '123e4567-e89b-42d3-a456-426614174000.jpg',
      );
      expect(result).toMatchObject({ photos: [photoUrl], isActive: true });
    });
  });

  // =====================================
  // HTL-02: GET HOTEL DETAILS
  // =====================================

  describe('getHotelById', () => {
    it('rejects an invalid MongoDB ID', async () => {
      await expect(
        service.getHotelById('invalid-id'),
      ).rejects.toThrow(BadRequestException);

      expect(
        MockHotelModel.findById,
      ).not.toHaveBeenCalled();
    });

    it('throws 404 when hotel does not exist', async () => {
      MockHotelModel.findById.mockReturnValue(
        queryResult(null),
      );

      await expect(
        service.getHotelById(hotelId),
      ).rejects.toThrow(NotFoundException);
    });

    it('returns an existing hotel', async () => {
      const result = await service.getHotelById(hotelId);

      expect(result).toEqual(hotel);

      expect(
        MockHotelModel.findById,
      ).toHaveBeenCalledWith(hotelId);
    });
  });

  // =====================================
  // HTL-01: UPDATE HOTEL
  // =====================================

  describe('updateHotel', () => {
    it('updates hotel information', async () => {
      const dto = {
        description: 'Updated description',
      };

      const updatedHotel = {
        ...hotel,
        ...dto,
      };

      MockHotelModel.findByIdAndUpdate.mockReturnValue(
        queryResult(updatedHotel),
      );

      const result = await service.updateHotel(
        hotelId,
        dto,
      );

      expect(result).toEqual(updatedHotel);

      expect(
        MockHotelModel.findByIdAndUpdate,
      ).toHaveBeenCalledWith(
        hotelId,
        { $set: dto },
        {
          new: true,
          runValidators: true,
        },
      );
    });

    it('rejects an invalid hotel ID', async () => {
      await expect(
        service.updateHotel('wrong-id', {
          name: 'Updated Hotel',
        }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  // =====================================
  // HTL-03: CREATE ROOM
  // =====================================

  describe('createRoom', () => {
    it('creates a room successfully', async () => {
      MockRoomModel.findOne.mockReturnValue(
        queryResult(null),
      );

      const savedRoom = {
        ...roomDto,
        hotelId: hotel._id,
        isActive: true,
      };

      mockRoomSave.mockResolvedValue(savedRoom);

      const result = await service.createRoom(
        hotelId,
        roomDto,
      );

      expect(result).toEqual(savedRoom);

      expect(
        MockRoomModel.findOne,
      ).toHaveBeenCalledWith({
        hotelId: hotel._id,
        name: roomDto.name,
      });

      expect(mockRoomSave).toHaveBeenCalledTimes(1);
    });

    it('rejects duplicate room names', async () => {
      await expect(
        service.createRoom(hotelId, roomDto),
      ).rejects.toThrow(ConflictException);

      expect(mockRoomSave).not.toHaveBeenCalled();
    });

    it('rejects a nonexistent hotel', async () => {
      MockHotelModel.findById.mockReturnValue(
        queryResult(null),
      );

      await expect(
        service.createRoom(hotelId, roomDto),
      ).rejects.toThrow(NotFoundException);
    });
  });

  // =====================================
  // HTL-05: UPDATE ROOM
  // =====================================

  describe('updateRoom', () => {
    it('updates room price successfully', async () => {
      const dto = {
        pricePerNight: 1800,
      };

      const updatedRoom = {
        ...room,
        ...dto,
      };

      MockRoomModel.findByIdAndUpdate.mockReturnValue(
        queryResult(updatedRoom),
      );

      const result = await service.updateRoom(
        hotelId,
        roomId,
        dto,
      );

      expect(result).toEqual(updatedRoom);

      expect(
        MockRoomModel.findByIdAndUpdate,
      ).toHaveBeenCalledWith(
        room._id,
        { $set: dto },
        {
          new: true,
          runValidators: true,
        },
      );
    });

    // NEW TEST: DUPLICATE ROOM NAME
    it('rejects renaming a room to an existing room name', async () => {
      MockRoomModel.findOne
        .mockReturnValueOnce(queryResult(room))
        .mockReturnValueOnce(
          queryResult({
            _id: new Types.ObjectId(),
            hotelId: hotel._id,
            name: 'Standard Room 102',
          }),
        );

      await expect(
        service.updateRoom(hotelId, roomId, {
          name: 'Standard Room 102',
        }),
      ).rejects.toThrow(ConflictException);

      expect(
        MockRoomModel.findByIdAndUpdate,
      ).not.toHaveBeenCalled();
    });

    it('rejects updating a nonexistent room', async () => {
      MockRoomModel.findOne.mockReturnValue(
        queryResult(null),
      );

      await expect(
        service.updateRoom(hotelId, roomId, {
          pricePerNight: 1800,
        }),
      ).rejects.toThrow(NotFoundException);
    });

    it('requires reservation integration before changing occupancy', async () => {
      await expect(
        service.updateRoom(hotelId, roomId, {
          maxOccupancy: 2,
        }),
      ).rejects.toThrow(
        ServiceUnavailableException,
      );
    });
  });

  // =====================================
  // HTL-04: CREATE ROOM AVAILABILITY
  // =====================================

  describe('createRoomAvailability', () => {
    it('creates an available date range', async () => {
      MockAvailabilityModel.findOne.mockReturnValue(
        queryResult(null),
      );

      const savedAvailability = {
        roomId: room._id,
        startDate: new Date('2026-12-01'),
        endDate: new Date('2026-12-10'),
        status: RoomAvailabilityStatus.AVAILABLE,
      };

      mockAvailabilitySave.mockResolvedValue(
        savedAvailability,
      );

      const result =
        await service.createRoomAvailability(
          hotelId,
          roomId,
          availabilityDto,
        );

      expect(result).toEqual(savedAvailability);

      expect(
        mockAvailabilitySave,
      ).toHaveBeenCalledTimes(1);
    });

    it('rejects overlapping date ranges', async () => {
      MockAvailabilityModel.findOne.mockReturnValue(
        queryResult({
          _id: new Types.ObjectId(),
          startDate: new Date('2026-12-05'),
          endDate: new Date('2026-12-15'),
        }),
      );

      await expect(
        service.createRoomAvailability(
          hotelId,
          roomId,
          availabilityDto,
        ),
      ).rejects.toThrow(ConflictException);

      expect(
        mockAvailabilitySave,
      ).not.toHaveBeenCalled();
    });

    it('rejects end date before start date', async () => {
      await expect(
        service.createRoomAvailability(
          hotelId,
          roomId,
          {
            ...availabilityDto,
            startDate: '2026-12-10',
            endDate: '2026-12-01',
          },
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects unavailable room', async () => {
      MockRoomModel.findOne.mockReturnValue(
        queryResult({
          ...room,
          isActive: false,
        }),
      );

      await expect(
        service.createRoomAvailability(
          hotelId,
          roomId,
          availabilityDto,
        ),
      ).rejects.toThrow(ConflictException);
    });

    it('requires booking integration before blocking a room', async () => {
      MockAvailabilityModel.findOne.mockReturnValue(
        queryResult(null),
      );

      await expect(
        service.createRoomAvailability(
          hotelId,
          roomId,
          {
            ...availabilityDto,
            status: RoomAvailabilityStatus.BLOCKED,
          },
        ),
      ).rejects.toThrow(
        ServiceUnavailableException,
      );
    });
  });

  // =====================================
  // HTL-05/06: UPDATE ROOM AVAILABILITY
  // =====================================

  describe('updateRoomAvailability', () => {
    const existingAvailability = {
      _id: new Types.ObjectId(availabilityId),
      roomId: new Types.ObjectId(roomId),
      startDate: new Date('2026-12-01'),
      endDate: new Date('2026-12-10'),
      status: 'Available' as 'Available' | 'Blocked',
      save: jest.fn<() => Promise<unknown>>(),
    };

    beforeEach(() => {
      existingAvailability.startDate =
        new Date('2026-12-01');

      existingAvailability.endDate =
        new Date('2026-12-10');

      existingAvailability.status = 'Available';
    });

    it('rejects invalid updated dates', async () => {
      MockAvailabilityModel.findOne.mockReturnValue(
        queryResult(existingAvailability),
      );

      await expect(
        service.updateRoomAvailability(
          hotelId,
          roomId,
          availabilityId,
          {
            startDate: '2026-12-20',
            endDate: '2026-12-10',
          },
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects overlapping updated ranges', async () => {
      MockAvailabilityModel.findOne
        .mockReturnValueOnce(
          queryResult(existingAvailability),
        )
        .mockReturnValueOnce(
          queryResult({
            _id: new Types.ObjectId(),
            startDate: new Date('2026-12-05'),
            endDate: new Date('2026-12-15'),
          }),
        );

      await expect(
        service.updateRoomAvailability(
          hotelId,
          roomId,
          availabilityId,
          {
            endDate: '2026-12-12',
          },
        ),
      ).rejects.toThrow(ConflictException);
    });
  });

  // =====================================
  // HTL-09/10: HOTEL POLICIES
  // =====================================

  describe('updateHotelPolicy', () => {
    it('rejects duplicate cancellation thresholds', async () => {
      const dto = {
        ...policyDto,
        cancellationTiers: [
          { daysBefore: 7, refundPercentage: 100 },
          { daysBefore: 7, refundPercentage: 50 },
        ],
      };

      await expect(
        service.updateHotelPolicy(hotelId, dto),
      ).rejects.toThrow(BadRequestException);

      expect(
        policyModel.findOne,
      ).not.toHaveBeenCalled();
    });

    it('requires check-in/out times when creating a new policy', async () => {
      policyModel.findOne.mockReturnValue(
        queryResult(null),
      );

      await expect(
        service.updateHotelPolicy(hotelId, {
          cancellationTiers: [
            { daysBefore: 7, refundPercentage: 100 },
          ],
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('updates an existing hotel policy', async () => {
      const existingPolicy = {
        hotelId: hotel._id,
        checkInTime: '15:00',
        checkOutTime: '11:00',
        cancellationTiers: [],
      };

      const updatedPolicy = {
        ...existingPolicy,
        ...policyDto,
      };

      policyModel.findOne.mockReturnValue(
        queryResult(existingPolicy),
      );

      policyModel.findOneAndUpdate.mockReturnValue(
        queryResult(updatedPolicy),
      );

      const result = await service.updateHotelPolicy(
        hotelId,
        policyDto,
      );

      expect(result).toEqual(updatedPolicy);

      expect(
        policyModel.findOneAndUpdate,
      ).toHaveBeenCalledWith(
        { hotelId: hotel._id },
        {
          $set: policyDto,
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
      );
    });
  });

  // =====================================
  // HTL-09/10: GET HOTEL POLICY
  // =====================================

  describe('getHotelPolicy', () => {
    it('returns hotel policy', async () => {
      const policy = {
        hotelId: hotel._id,
        ...policyDto,
      };

      policyModel.findOne.mockReturnValue(
        queryResult(policy),
      );

      const result = await service.getHotelPolicy(
        hotelId,
      );

      expect(result).toEqual(policy);
    });

    it('throws 404 if policy does not exist', async () => {
      policyModel.findOne.mockReturnValue(
        queryResult(null),
      );

      await expect(
        service.getHotelPolicy(hotelId),
      ).rejects.toThrow(NotFoundException);
    });
  });

  // =====================================
  // ACC-15: HOTEL PROVIDER STATUS
  // =====================================

  describe('hotel provider status', () => {
    it('deactivates a hotel', async () => {
      const savedHotel = {
        ...hotel,
        isActive: true,
        save: jest.fn<() => Promise<unknown>>(),
      };

      savedHotel.save.mockImplementation(
        async () => savedHotel,
      );

      MockHotelModel.findById.mockReturnValue(
        queryResult(savedHotel),
      );

      const result = await service.deactivateHotel(
        hotelId,
      );

      expect(savedHotel.isActive).toBe(false);
      expect(savedHotel.save).toHaveBeenCalledTimes(1);
      expect(result).toEqual(savedHotel);
    });

    it('reactivates a hotel', async () => {
      const savedHotel = {
        ...hotel,
        isActive: false,
        save: jest.fn<() => Promise<unknown>>(),
      };

      savedHotel.save.mockImplementation(
        async () => savedHotel,
      );

      MockHotelModel.findById.mockReturnValue(
        queryResult(savedHotel),
      );

      const result = await service.reactivateHotel(
        hotelId,
      );

      expect(savedHotel.isActive).toBe(true);
      expect(savedHotel.save).toHaveBeenCalledTimes(1);
      expect(result).toEqual(savedHotel);
    });
  });
});
