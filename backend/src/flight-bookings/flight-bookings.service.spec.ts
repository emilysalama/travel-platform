import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getModelToken } from '@nestjs/mongoose';
import { FlightBookingsService } from './flight-bookings.service';
import { FlightBooking } from './schemas/flight-booking.schema';
import { BookingStatus, Role } from '../common/enums';
import { CabinClass } from '../flights/enums/cabin-class.enum';
import { PassengerType } from './enums/passenger-type.enum';
import type { AuthUser } from '../auth/auth-user.interface';

describe('FlightBookingsService', () => {
  let service: FlightBookingsService;
  let mockModel: any;

  const mockUser: AuthUser = {
    id: '672fd3456789abcd12345678',
    name: 'Ziad Islam',
    email: 'ziad@example.com',
    role: Role.USER,
    mustChangePassword: false,
  };

  const otherUser: AuthUser = {
    id: '672fd3456789abcd87654321',
    name: 'Other User',
    email: 'other@example.com',
    role: Role.USER,
    mustChangePassword: false,
  };

  const adminUser: AuthUser = {
    id: '672fd3456789abcd99999999',
    name: 'Admin User',
    email: 'admin@example.com',
    role: Role.ADMIN,
    mustChangePassword: false,
  };

  beforeEach(async () => {
    mockModel = jest.fn().mockImplementation((data) => ({
      ...data,
      _id: '672fd3456789abcd12345678',
      save: jest.fn().mockResolvedValue({
        _id: '672fd3456789abcd12345678',
        ...data,
      }),
    }));

    mockModel.findById = jest.fn();
    mockModel.find = jest.fn();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        FlightBookingsService,
        {
          provide: getModelToken(FlightBooking.name),
          useValue: mockModel,
        },
      ],
    }).compile();

    service = module.get<FlightBookingsService>(FlightBookingsService);
  });

  describe('holdSeats (FLT-22)', () => {
    it('creates booking with Pending Payment and 10-minute hold expiry', async () => {
      const result = await service.holdSeats(
        {
          flightId: '672fd3456789abcd12345678',
          cabinClass: CabinClass.ECONOMY,
          passengers: [
            {
              fullName: 'Ziad Islam',
              dateOfBirth: '1995-01-01',
              passportNumber: 'A12345678',
              type: PassengerType.ADULT,
            },
          ],
        },
        mockUser.id,
      );

      expect(result.status).toBe(BookingStatus.PENDING_PAYMENT);
      expect(result.bookingReference).toMatch(/^FB-[A-Z0-9]{6}$/);
      expect(result.expiresAt.getTime()).toBeGreaterThan(Date.now());
    });
  });

  describe('getBookingById ownership (ACC-11, FLT-25)', () => {
    it('allows the booking owner to view details', async () => {
      mockModel.findById.mockReturnValue({
        exec: jest.fn().mockResolvedValue({
          _id: '672fd3456789abcd12345678',
          user: mockUser.id,
          bookingReference: 'FB-ABC123',
          status: BookingStatus.CONFIRMED,
          segments: [],
          passengers: [],
          totalSeats: 1,
          fareTotal: 400,
          baggageTotal: 0,
          totalAmount: 400,
          currency: 'USD',
          expiresAt: new Date(),
        }),
      });

      const booking = await service.getBookingById('672fd3456789abcd12345678', mockUser);
      expect(booking.bookingReference).toBe('FB-ABC123');
    });

    it('allows admin to view booking details', async () => {
      mockModel.findById.mockReturnValue({
        exec: jest.fn().mockResolvedValue({
          _id: '672fd3456789abcd12345678',
          user: mockUser.id,
          bookingReference: 'FB-ABC123',
          status: BookingStatus.CONFIRMED,
          segments: [],
          passengers: [],
          totalSeats: 1,
          fareTotal: 400,
          baggageTotal: 0,
          totalAmount: 400,
          currency: 'USD',
          expiresAt: new Date(),
        }),
      });

      const booking = await service.getBookingById('672fd3456789abcd12345678', adminUser);
      expect(booking.bookingReference).toBe('FB-ABC123');
    });

    it('rejects access from non-owner user (ACC-11)', async () => {
      mockModel.findById.mockReturnValue({
        exec: jest.fn().mockResolvedValue({
          _id: '672fd3456789abcd12345678',
          user: mockUser.id,
        }),
      });

      await expect(
        service.getBookingById('672fd3456789abcd12345678', otherUser),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('cancelBooking (FLT-26)', () => {
    it('blocks cancellation after flight departure', async () => {
      const pastDeparture = new Date(Date.now() - 3600 * 1000);
      mockModel.findById.mockReturnValue({
        exec: jest.fn().mockResolvedValue({
          _id: '672fd3456789abcd12345678',
          user: mockUser.id,
          status: BookingStatus.CONFIRMED,
          segments: [{ departureTime: pastDeparture }],
        }),
      });

      await expect(
        service.cancelBooking('672fd3456789abcd12345678', mockUser, {}),
      ).rejects.toThrow(BadRequestException);
    });
  });
});
