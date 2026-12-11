import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Test, TestingModule } from '@nestjs/testing';
import { Types } from 'mongoose';
import { Airline } from '../airlines/schemas/airline.schema';
import { Airport } from '../reference/schemas/airport.schema';
import { FlightStatus, ProviderType, Role } from '../common/enums';
import type { AuthUser } from '../auth/auth-user.interface';
import { CreateFlightDto } from './dto/create-flight.dto';
import { Flight } from './schemas/flight.schema';
import { FlightsService } from './flights.service';

describe('FlightsService.createFlight (FLT-03)', () => {
  let service: FlightsService;
  let airlineModel: any;
  let airportModel: any;
  let flightModel: any;

  const airlineId = new Types.ObjectId();
  const user: AuthUser = {
    id: 'user-1',
    name: 'Airline Moderator',
    email: 'moderator@example.test',
    role: Role.AIRLINE_MODERATOR,
    providerType: ProviderType.AIRLINE,
    providerId: airlineId.toString(),
    mustChangePassword: false,
  };
  const dto: CreateFlightDto = {
    flightNumber: 'MS 123',
    departureAirport: 'CAI',
    arrivalAirport: 'DXB',
    departureLocalDateTime: '2028-12-01T08:00',
    arrivalLocalDateTime: '2028-12-01T13:00',
  };

  const query = (value: unknown) => ({
    lean: () => ({ exec: jest.fn().mockResolvedValue(value) }),
  });

  beforeEach(async () => {
    airlineModel = {
      findById: jest.fn().mockReturnValue(
        query({ _id: airlineId, name: 'Cairo Air', logo: '/logos/cairo.png' }),
      ),
    };
    airportModel = {
      findOne: jest.fn(({ iataCode }: { iataCode: string }) =>
        query(
          iataCode === 'CAI'
            ? { iataCode, timeZone: 'UTC', name: 'Cairo Airport' }
            : iataCode === 'DXB'
              ? { iataCode, timeZone: 'Etc/GMT-2', name: 'Dubai Airport' }
              : null,
        ),
      ),
    };
    flightModel = {
      findOne: jest.fn().mockReturnValue({
        select: () => query(null),
      }),
      create: jest.fn().mockImplementation(async (data) => ({
        toObject: () => ({ _id: 'flight-1', ...data }),
      })),
      updateMany: jest.fn().mockReturnValue({
        exec: jest.fn().mockResolvedValue({ modifiedCount: 2 }),
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        FlightsService,
        { provide: getModelToken(Airline.name), useValue: airlineModel },
        { provide: getModelToken(Airport.name), useValue: airportModel },
        { provide: getModelToken(Flight.name), useValue: flightModel },
      ],
    }).compile();
    service = module.get(FlightsService);
  });

  it('converts each airport-local time to UTC and uses the authenticated airline', async () => {
    const created = await service.createFlight(dto, user);
    const data = flightModel.create.mock.calls[0][0];

    expect(data).toMatchObject({
      flightNumber: 'MS 123',
      airlineId,
      airlineName: 'Cairo Air',
      airlineLogo: '/logos/cairo.png',
      departureAirport: 'CAI',
      arrivalAirport: 'DXB',
      departureLocalDate: '2028-12-01',
    });
    expect(data.departureTimeUtc.toISOString()).toBe('2028-12-01T08:00:00.000Z');
    expect(data.arrivalTimeUtc.toISOString()).toBe('2028-12-01T11:00:00.000Z');
    expect(created._id).toBe('flight-1');
  });

  it('copies the airline baggage and cancellation policies onto the new flight (FLT-08, FLT-09)', async () => {
    airlineModel.findById.mockReturnValue(
      query({
        _id: airlineId,
        name: 'Cairo Air',
        extraBagPrice: 200,
        maxExtraBagsPerPassenger: 2,
        cancellationPolicy: [
          { daysBeforeDeparture: 7, refundPercentage: 100 },
          { daysBeforeDeparture: 3, refundPercentage: 50 },
        ],
      }),
    );
    await service.createFlight(dto, user);
    expect(flightModel.create.mock.calls[0][0]).toMatchObject({
      extraBagPrice: 200,
      maxExtraBagsPerPassenger: 2,
      cancellationPolicy: [
        { daysBeforeDeparture: 7, refundPercentage: 100 },
        { daysBeforeDeparture: 3, refundPercentage: 50 },
      ],
    });
  });

  it('starts a flight with no extra bags and no tiers when the airline has no policy yet', async () => {
    await service.createFlight(dto, user);
    expect(flightModel.create.mock.calls[0][0]).toMatchObject({
      extraBagPrice: 0,
      maxExtraBagsPerPassenger: 0,
      cancellationPolicy: [],
    });
  });

  it('rejects identical airports', async () => {
    await expect(
      service.createFlight(
        { ...dto, arrivalAirport: dto.departureAirport },
        user,
      ),
    ).rejects.toThrow(BadRequestException);
    expect(airportModel.findOne).not.toHaveBeenCalled();
  });

  it('rejects airports that are not in the reference collection', async () => {
    airportModel.findOne.mockImplementation(({ iataCode }: { iataCode: string }) =>
      query(iataCode === 'CAI' ? { iataCode, timeZone: 'UTC' } : null),
    );
    await expect(service.createFlight(dto, user)).rejects.toThrow(
      BadRequestException,
    );
    expect(flightModel.create).not.toHaveBeenCalled();
  });

  it('rejects arrival at or before departure after timezone conversion', async () => {
    await expect(
      service.createFlight(
        { ...dto, arrivalLocalDateTime: '2028-12-01T09:00' },
        user,
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects a departure in the past', async () => {
    await expect(
      service.createFlight(
        {
          ...dto,
          departureLocalDateTime: '2000-01-01T08:00',
          arrivalLocalDateTime: '2000-01-01T13:00',
        },
        user,
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects an existing flight number on the same local departure date', async () => {
    flightModel.findOne.mockReturnValue({
      select: () => query({ _id: new Types.ObjectId() }),
    });
    await expect(service.createFlight(dto, user)).rejects.toThrow(
      ConflictException,
    );
  });

  it('rejects a user who is not assigned as an airline moderator', async () => {
    await expect(
      service.createFlight(dto, { ...user, providerType: ProviderType.HOTEL }),
    ).rejects.toThrow(ForbiddenException);
    expect(airlineModel.findById).not.toHaveBeenCalled();
  });

  it('converts a duplicate-key race to a conflict', async () => {
    flightModel.create.mockRejectedValue({ code: 11000 });
    await expect(service.createFlight(dto, user)).rejects.toThrow(
      ConflictException,
    );
  });

  it('marks only Scheduled flights with past departures as Departed', async () => {
    await expect(service.markFlightsDeparted()).resolves.toBe(2);
    expect(flightModel.updateMany).toHaveBeenCalledWith(
      {
        status: FlightStatus.SCHEDULED,
        departureTimeUtc: { $lte: expect.any(Date) },
      },
      { $set: { status: FlightStatus.DEPARTED } },
    );
  });
});
