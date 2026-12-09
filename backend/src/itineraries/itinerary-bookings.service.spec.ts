import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { Types } from 'mongoose';
import { BookingStatus } from '../common/enums';
import { FlightBooking } from '../flight-bookings/schemas/flight-booking.schema';
import { HotelBooking } from '../hotel-bookings/schemas/hotel-booking.schema';
import { Hotel } from '../hotels/schemas/hotel.schema';
import { ItinerariesService } from './itineraries.service';
import { ItineraryBookingsService } from './itinerary-bookings.service';
import { ItineraryBookingLink } from './schemas/itinerary-booking-link.schema';
import { ItineraryDay } from './schemas/itinerary-day.schema';

describe('ItineraryBookingsService (ITN-27)', () => {
  let service: ItineraryBookingsService;
  const userId = new Types.ObjectId().toHexString();
  const itineraryId = new Types.ObjectId().toHexString();
  const dayId = new Types.ObjectId().toHexString();
  const bookingId = new Types.ObjectId().toHexString();

  let linkModel: any;
  let dayModel: any;
  let flightBookingModel: any;
  let hotelBookingModel: any;
  let hotelModel: any;
  let itinerariesService: any;

  beforeEach(async () => {
    linkModel = {
      find: jest.fn(),
      findOne: jest.fn(),
      create: jest.fn(),
      findOneAndDelete: jest.fn(),
    };
    dayModel = { findOne: jest.fn() };
    flightBookingModel = { findOne: jest.fn(), find: jest.fn() };
    hotelBookingModel = { findOne: jest.fn(), find: jest.fn() };
    hotelModel = { findById: jest.fn() };
    itinerariesService = {
      getOwnedOrFail: jest
        .fn()
        .mockResolvedValue({ _id: new Types.ObjectId(itineraryId) }),
    };

    const module = await Test.createTestingModule({
      providers: [
        ItineraryBookingsService,
        { provide: getModelToken(ItineraryBookingLink.name), useValue: linkModel },
        { provide: getModelToken(ItineraryDay.name), useValue: dayModel },
        { provide: getModelToken(FlightBooking.name), useValue: flightBookingModel },
        { provide: getModelToken(HotelBooking.name), useValue: hotelBookingModel },
        { provide: getModelToken(Hotel.name), useValue: hotelModel },
        { provide: ItinerariesService, useValue: itinerariesService },
      ],
    }).compile();

    service = module.get(ItineraryBookingsService);
  });

  it('links a Confirmed flight booking to an itinerary day', async () => {
    dayModel.findOne.mockReturnValue({ lean: () => Promise.resolve({ _id: new Types.ObjectId(dayId) }) });
    linkModel.findOne.mockReturnValue({ lean: () => Promise.resolve(null) });
    flightBookingModel.findOne.mockReturnValue({
      lean: () =>
        Promise.resolve({
          _id: new Types.ObjectId(bookingId),
          status: BookingStatus.CONFIRMED,
          bookingReference: 'FB-123456',
          totalAmount: 450,
          currency: 'USD',
          segments: [
            {
              airlineName: 'EgyptAir',
              flightNumber: 'MS 777',
              departureAirport: 'CAI',
              arrivalAirport: 'LHR',
            },
          ],
        }),
    });
    linkModel.create.mockResolvedValue({
      toObject: () => ({
        bookingType: 'flight',
        reference: 'FB-123456',
        amount: 450,
        currency: 'USD',
      }),
    });

    const result = await service.link(itineraryId, userId, {
      dayId,
      bookingType: 'flight',
      bookingId,
    });

    expect(result.reference).toBe('FB-123456');
    expect(result.amount).toBe(450);
  });

  it('rejects linking a non-Confirmed booking', async () => {
    dayModel.findOne.mockReturnValue({ lean: () => Promise.resolve({ _id: new Types.ObjectId(dayId) }) });
    linkModel.findOne.mockReturnValue({ lean: () => Promise.resolve(null) });
    flightBookingModel.findOne.mockReturnValue({
      lean: () =>
        Promise.resolve({
          _id: new Types.ObjectId(bookingId),
          status: BookingStatus.PENDING_PAYMENT,
          bookingReference: 'FB-999999',
          totalAmount: 300,
          currency: 'USD',
        }),
    });

    await expect(
      service.link(itineraryId, userId, { dayId, bookingType: 'flight', bookingId }),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects duplicate booking links with ConflictException', async () => {
    dayModel.findOne.mockReturnValue({ lean: () => Promise.resolve({ _id: new Types.ObjectId(dayId) }) });
    linkModel.findOne.mockReturnValue({ lean: () => Promise.resolve({ _id: new Types.ObjectId() }) });

    await expect(
      service.link(itineraryId, userId, { dayId, bookingType: 'flight', bookingId }),
    ).rejects.toThrow(ConflictException);
  });

  it('throws NotFoundException when unlinking a missing link', async () => {
    linkModel.findOneAndDelete.mockReturnValue({ lean: () => Promise.resolve(null) });

    await expect(
      service.unlink(itineraryId, new Types.ObjectId().toHexString(), userId),
    ).rejects.toThrow(NotFoundException);
  });

  it('skips cancelled bookings when listing linked bookings', async () => {
    const confirmedId = new Types.ObjectId();
    const cancelledId = new Types.ObjectId();
    linkModel.find.mockReturnValue({
      sort: () => ({
        lean: () =>
          Promise.resolve([
            { bookingType: 'flight', bookingId: confirmedId, amount: 400 },
            { bookingType: 'flight', bookingId: cancelledId, amount: 300 },
          ]),
      }),
    });
    flightBookingModel.find.mockReturnValue({
      select: () => ({
        lean: () => Promise.resolve([{ _id: confirmedId }]),
      }),
    });

    const result = await service.list(itineraryId, userId);
    expect(result.bookings).toHaveLength(1);
    expect(result.bookings[0].bookingId).toEqual(confirmedId);
  });
});
