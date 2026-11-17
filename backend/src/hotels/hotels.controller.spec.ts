import {
  describe,
  it,
  expect,
  jest,
  beforeEach,
} from '@jest/globals';

import {
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';

import { HotelsController } from './hotels.controller';
import { HotelsService } from './hotels.service';

describe('HotelsController', () => {
  let controller: HotelsController;

  const hotelId = '507f1f77bcf86cd799439011';

  // =====================================
  // MOCK HOTEL SERVICE
  // =====================================

  const mockHotelsService = {
    getHotelDetails:
      jest.fn<(hotelId: string) => Promise<any>>(),

    getHotelRooms:
      jest.fn<(hotelId: string) => Promise<any>>(),

    getHotelPolicy:
      jest.fn<(hotelId: string) => Promise<any>>(),
  };

  // =====================================
  // SETUP
  // =====================================

  beforeEach(() => {
    jest.resetAllMocks();

    controller = new HotelsController(
      mockHotelsService as unknown as HotelsService,
    );
  });

  // =====================================
  // HTL-02: GET HOTEL DETAILS
  // =====================================

  describe('getHotel', () => {
    it('returns hotel details successfully', async () => {
      const hotelDetails = {
        _id: hotelId,
        name: 'Test Hotel',
        city: 'Cairo',
        country: 'Egypt',
        isActive: true,
        rooms: [],
        policies: null,
      };

      mockHotelsService.getHotelDetails.mockResolvedValue(
        hotelDetails,
      );

      const result = await controller.getHotel(hotelId);

      expect(result).toEqual(hotelDetails);

      expect(
        mockHotelsService.getHotelDetails,
      ).toHaveBeenCalledWith(hotelId);

      expect(
        mockHotelsService.getHotelDetails,
      ).toHaveBeenCalledTimes(1);
    });

    it('propagates an invalid hotel ID error', async () => {
      mockHotelsService.getHotelDetails.mockRejectedValue(
        new BadRequestException('Invalid MongoDB ObjectId'),
      );

      await expect(
        controller.getHotel('invalid-id'),
      ).rejects.toThrow(BadRequestException);
    });

    it('propagates hotel not found error', async () => {
      mockHotelsService.getHotelDetails.mockRejectedValue(
        new NotFoundException('Hotel not found'),
      );

      await expect(
        controller.getHotel(hotelId),
      ).rejects.toThrow(NotFoundException);
    });
  });

  // =====================================
  // HTL-03: GET HOTEL ROOMS
  // =====================================

  describe('getHotelRooms', () => {
    it('returns all rooms belonging to a hotel', async () => {
      const rooms = [
        {
          _id: '507f191e810c19729de860ea',
          name: 'Deluxe Room 101',
          type: 'Deluxe',
          numberOfBeds: 2,
          maxOccupancy: 3,
          pricePerNight: 1500,
          isActive: true,
        },
        {
          _id: '507f191e810c19729de860eb',
          name: 'Standard Room 102',
          type: 'Standard',
          numberOfBeds: 1,
          maxOccupancy: 2,
          pricePerNight: 900,
          isActive: true,
        },
      ];

      mockHotelsService.getHotelRooms.mockResolvedValue(
        rooms,
      );

      const result = await controller.getHotelRooms(
        hotelId,
      );

      expect(result).toEqual(rooms);

      expect(
        mockHotelsService.getHotelRooms,
      ).toHaveBeenCalledWith(hotelId);

      expect(
        mockHotelsService.getHotelRooms,
      ).toHaveBeenCalledTimes(1);
    });

    it('returns an empty array when a hotel has no rooms', async () => {
      mockHotelsService.getHotelRooms.mockResolvedValue(
        [],
      );

      const result = await controller.getHotelRooms(
        hotelId,
      );

      expect(result).toEqual([]);
    });

    it('propagates hotel not found error', async () => {
      mockHotelsService.getHotelRooms.mockRejectedValue(
        new NotFoundException('Hotel not found'),
      );

      await expect(
        controller.getHotelRooms(hotelId),
      ).rejects.toThrow(NotFoundException);
    });

    it('propagates an invalid hotel ID error', async () => {
      mockHotelsService.getHotelRooms.mockRejectedValue(
        new BadRequestException('Invalid MongoDB ObjectId'),
      );

      await expect(
        controller.getHotelRooms('invalid-id'),
      ).rejects.toThrow(BadRequestException);
    });
  });

  // =====================================
  // HTL-09/10: GET HOTEL POLICIES
  // =====================================

  describe('getHotelPolicies', () => {
    it('returns hotel policies successfully', async () => {
      const policy = {
        hotelId,
        checkInTime: '14:00',
        checkOutTime: '12:00',
        cancellationTiers: [
          {
            daysBefore: 7,
            refundPercentage: 100,
          },
          {
            daysBefore: 3,
            refundPercentage: 50,
          },
          {
            daysBefore: 0,
            refundPercentage: 0,
          },
        ],
      };

      mockHotelsService.getHotelPolicy.mockResolvedValue(
        policy,
      );

      const result = await controller.getHotelPolicies(
        hotelId,
      );

      expect(result).toEqual(policy);

      expect(
        mockHotelsService.getHotelPolicy,
      ).toHaveBeenCalledWith(hotelId);

      expect(
        mockHotelsService.getHotelPolicy,
      ).toHaveBeenCalledTimes(1);
    });

    it('propagates policy not found error', async () => {
      mockHotelsService.getHotelPolicy.mockRejectedValue(
        new NotFoundException('Hotel policy not found'),
      );

      await expect(
        controller.getHotelPolicies(hotelId),
      ).rejects.toThrow(NotFoundException);
    });

    it('propagates an invalid hotel ID error', async () => {
      mockHotelsService.getHotelPolicy.mockRejectedValue(
        new BadRequestException('Invalid MongoDB ObjectId'),
      );

      await expect(
        controller.getHotelPolicies('invalid-id'),
      ).rejects.toThrow(BadRequestException);
    });
  });
});
