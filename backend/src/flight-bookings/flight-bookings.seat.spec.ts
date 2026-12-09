import { BadRequestException, ConflictException } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { Types } from 'mongoose';
import { BookingStatus, Role } from '../common/enums';
import { Flight } from '../flights/schemas/flight.schema';
import { PassengerType } from './enums/passenger-type.enum';
import { FlightBookingsService } from './flight-bookings.service';
import { FlightBooking } from './schemas/flight-booking.schema';

describe('FlightBookingsService seat selection (FLT-28)', () => {
  let service: FlightBookingsService;
  const userId = new Types.ObjectId();
  const bookingId = new Types.ObjectId();
  const flightId = new Types.ObjectId();
  const user = { id: userId.toHexString(), email: 'u@example.com', role: Role.USER, mustChangePassword: false };

  let bookingModel: any;
  let flightModel: any;

  beforeEach(async () => {
    bookingModel = {
      findById: jest.fn(),
      findOne: jest.fn(),
      find: jest.fn(),
    };
    flightModel = { findById: jest.fn() };

    const module = await Test.createTestingModule({
      providers: [
        FlightBookingsService,
        { provide: getModelToken(FlightBooking.name), useValue: bookingModel },
        { provide: getModelToken(Flight.name), useValue: flightModel },
      ],
    }).compile();

    service = module.get(FlightBookingsService);
  });

  it('assigns an available seat to an adult passenger on a Confirmed booking', async () => {
    const doc: any = {
      _id: bookingId,
      bookingReference: 'FB-123456',
      user: userId,
      status: BookingStatus.CONFIRMED,
      isRoundTrip: false,
      segments: [{ flightId, cabinClass: 'Economy', flightNumber: 'MS 1', airlineName: 'EA', departureAirport: 'CAI', arrivalAirport: 'LHR', departureTime: new Date(), arrivalTime: new Date(), seatPrice: 400 }],
      passengers: [{ fullName: 'John', type: PassengerType.ADULT, passportNumber: 'P123', extraBags: 0, extraBaggageFee: 0 }],
      totalSeats: 1,
      fareTotal: 400,
      baggageTotal: 0,
      totalAmount: 400,
      currency: 'USD',
      expiresAt: new Date(),
      save: jest.fn(),
    };
    doc.save.mockResolvedValue(doc);
    bookingModel.findById.mockReturnValue({ exec: () => Promise.resolve(doc) });
    flightModel.findById.mockReturnValue({
      lean: () => ({
        exec: () =>
          Promise.resolve({
            _id: flightId,
            cabins: [{ cabinClass: 'Economy', totalSeats: 100 }],
          }),
      }),
    });
    bookingModel.findOne.mockReturnValue({
      select: () => ({ lean: () => ({ exec: () => Promise.resolve(null) }) }),
    });

    const result = await service.selectSeat(bookingId.toHexString(), user, {
      passengerPassport: 'P123',
      seatNumber: '12a',
    });

    expect(result.passengers[0].seatNumber).toBe('12A');
    expect(bookingModel.findOne).toHaveBeenCalledWith(
      expect.objectContaining({
        segments: {
          $elemMatch: { flightId, cabinClass: 'Economy' },
        },
      }),
    );
  });

  it('rejects seat selection when seat is already taken in the same cabin', async () => {
    const doc: any = {
      _id: bookingId,
      user: userId,
      status: BookingStatus.CONFIRMED,
      segments: [{ flightId, cabinClass: 'Economy' }],
      passengers: [{ fullName: 'John', type: PassengerType.ADULT, passportNumber: 'P123' }],
    };
    bookingModel.findById.mockReturnValue({ exec: () => Promise.resolve(doc) });
    flightModel.findById.mockReturnValue({
      lean: () => ({
        exec: () =>
          Promise.resolve({
            _id: flightId,
            cabins: [{ cabinClass: 'Economy', totalSeats: 100 }],
          }),
      }),
    });
    bookingModel.findOne.mockReturnValue({
      select: () => ({ lean: () => ({ exec: () => Promise.resolve({ _id: new Types.ObjectId() }) }) }),
    });

    await expect(
      service.selectSeat(bookingId.toHexString(), user, {
        passengerPassport: 'P123',
        seatNumber: '12A',
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('rejects seats exceeding the cabin totalSeats capacity', async () => {
    const doc: any = {
      _id: bookingId,
      user: userId,
      status: BookingStatus.CONFIRMED,
      segments: [{ flightId, cabinClass: 'Economy' }],
      passengers: [{ fullName: 'John', type: PassengerType.ADULT, passportNumber: 'P123' }],
    };
    bookingModel.findById.mockReturnValue({ exec: () => Promise.resolve(doc) });
    flightModel.findById.mockReturnValue({
      lean: () => ({
        exec: () =>
          Promise.resolve({
            _id: flightId,
            cabins: [{ cabinClass: 'Economy', totalSeats: 50 }],
          }),
      }),
    });

    // 9C is seat index 51 (> 50)
    await expect(
      service.selectSeat(bookingId.toHexString(), user, {
        passengerPassport: 'P123',
        seatNumber: '9C',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects seat selection for an infant passenger', async () => {
    const doc: any = {
      _id: bookingId,
      user: userId,
      status: BookingStatus.CONFIRMED,
      segments: [{ flightId }],
      passengers: [{ fullName: 'Baby', type: PassengerType.INFANT, passportNumber: 'P999' }],
    };
    bookingModel.findById.mockReturnValue({ exec: () => Promise.resolve(doc) });

    await expect(
      service.selectSeat(bookingId.toHexString(), user, {
        passengerPassport: 'P999',
        seatNumber: '5C',
      }),
    ).rejects.toThrow(BadRequestException);
  });
});
