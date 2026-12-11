import { BadRequestException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getModelToken } from '@nestjs/mongoose';
import { Airline } from '../airlines/schemas/airline.schema';
import { FlightsService } from './flights.service';
import { Airport } from '../reference/schemas/airport.schema';
import { Flight } from './schemas/flight.schema';
import { SearchFlightsDto } from './dto/search-flights.dto';
import { CabinClass } from './enums/cabin-class.enum';
import { FlightStatus } from '../common/enums';

describe('FlightsService', () => {
  let service: FlightsService;
  let mockAirlineModel: any;
  let mockAirportModel: any;
  let mockFlightModel: any;

  beforeEach(async () => {
    mockAirportModel = {
      findOne: jest.fn(),
    };
    mockAirlineModel = {
      findById: jest.fn(),
      find: jest.fn().mockReturnValue({
        select: () => ({
          lean: () => ({ exec: jest.fn().mockResolvedValue([]) }),
        }),
      }),
    };
    mockFlightModel = {
      find: jest.fn(),
      findById: jest.fn(),
      findOne: jest.fn(),
      create: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        FlightsService,
        {
          provide: getModelToken(Airline.name),
          useValue: mockAirlineModel,
        },
        {
          provide: getModelToken(Airport.name),
          useValue: mockAirportModel,
        },
        {
          provide: getModelToken(Flight.name),
          useValue: mockFlightModel,
        },
      ],
    }).compile();

    service = module.get<FlightsService>(FlightsService);
  });

  describe('searchFlights airport validation (FLT-02)', () => {
    it('throws BadRequestException if departure airport does not exist', async () => {
      mockAirportModel.findOne.mockImplementation(({ iataCode }: { iataCode: string }) => ({
        lean: () => ({
          exec: jest.fn().mockResolvedValue(iataCode === 'LHR' ? { iataCode: 'LHR', timeZone: 'Europe/London' } : null),
        }),
      }));

      const query: SearchFlightsDto = {
        departureAirport: 'XYZ',
        arrivalAirport: 'LHR',
        departureDate: '2026-12-01',
        adults: 1,
        children: 0,
        infants: 0,
        page: 1,
        sortBy: undefined as any,
        sortOrder: undefined as any,
      };

      await expect(service.searchFlights(query)).rejects.toThrow(BadRequestException);
    });

    it('throws BadRequestException if arrival airport does not exist', async () => {
      mockAirportModel.findOne.mockImplementation(({ iataCode }: { iataCode: string }) => ({
        lean: () => ({
          exec: jest.fn().mockResolvedValue(iataCode === 'CAI' ? { iataCode: 'CAI', timeZone: 'Africa/Cairo' } : null),
        }),
      }));

      const query: SearchFlightsDto = {
        departureAirport: 'CAI',
        arrivalAirport: 'XYZ',
        departureDate: '2026-12-01',
        adults: 1,
        children: 0,
        infants: 0,
        page: 1,
        sortBy: undefined as any,
        sortOrder: undefined as any,
      };

      await expect(service.searchFlights(query)).rejects.toThrow(BadRequestException);
    });
  });

  describe('searchFlights matching logic (FLT-11, FLT-15)', () => {
    it('returns matching scheduled flights with sufficient seats', async () => {
      mockAirportModel.findOne.mockImplementation(({ iataCode }: { iataCode: string }) => ({
        lean: () => ({
          exec: jest.fn().mockResolvedValue({
            iataCode,
            name: `${iataCode} Airport`,
            timeZone: 'UTC',
          }),
        }),
      }));

      const departureTimeUtc = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
      departureTimeUtc.setUTCHours(10, 0, 0, 0);
      const arrivalTimeUtc = new Date(
        departureTimeUtc.getTime() + 5 * 60 * 60 * 1000,
      );
      const departureDate = departureTimeUtc.toISOString().slice(0, 10);

      const sampleFlight = {
        _id: '672fd3456789abcd12345678',
        flightNumber: 'MS 777',
        airlineName: 'EgyptAir',
        departureAirport: 'CAI',
        arrivalAirport: 'LHR',
        departureTimeUtc,
        arrivalTimeUtc,
        status: FlightStatus.SCHEDULED,
        cabins: [
          {
            cabinClass: CabinClass.ECONOMY,
            price: 500,
            totalSeats: 100,
            availableSeats: 50,
          },
        ],
        extraBagPrice: 50,
        maxExtraBagsPerPassenger: 2,
        cancellationPolicy: [],
      };

      mockFlightModel.find.mockReturnValue({
        lean: () => ({
          exec: jest.fn().mockResolvedValue([sampleFlight]),
        }),
      });

      const query: SearchFlightsDto = {
        departureAirport: 'CAI',
        arrivalAirport: 'LHR',
        departureDate,
        adults: 2,
        children: 0,
        infants: 0,
        page: 1,
        sortBy: undefined as any,
        sortOrder: undefined as any,
      };

      const result: any = await service.searchFlights(query);
      expect(result.data.length).toBe(1);
      expect(result.data[0].flightNumber).toBe('MS 777');
      const filter = mockFlightModel.find.mock.calls[0][0];
      expect(filter.departureTimeUtc.$gt).toBeInstanceOf(Date);
      expect(filter.departureTimeUtc.$gt.getTime()).toBeLessThan(
        sampleFlight.departureTimeUtc.getTime(),
      );
    });

    it('does not return a Scheduled flight whose departure is at or before search time', async () => {
      mockAirportModel.findOne.mockImplementation(({ iataCode }: { iataCode: string }) => ({
        lean: () => ({
          exec: jest.fn().mockResolvedValue({
            iataCode,
            name: `${iataCode} Airport`,
            timeZone: 'UTC',
          }),
        }),
      }));
      const pastFlight = {
        _id: '672fd3456789abcd12345678',
        flightNumber: 'MS 777',
        airlineName: 'EgyptAir',
        departureAirport: 'CAI',
        arrivalAirport: 'LHR',
        departureTimeUtc: new Date(Date.now() - 1000),
        arrivalTimeUtc: new Date(Date.now() + 3600000),
        status: FlightStatus.SCHEDULED,
        cabins: [
          {
            cabinClass: CabinClass.ECONOMY,
            price: 500,
            totalSeats: 100,
            availableSeats: 50,
          },
        ],
        extraBagPrice: 50,
        maxExtraBagsPerPassenger: 2,
        cancellationPolicy: [],
      };
      mockFlightModel.find.mockImplementation((filter: any) => ({
        lean: () => ({
          exec: jest.fn().mockResolvedValue(
            pastFlight.departureTimeUtc > filter.departureTimeUtc.$gt
              ? [pastFlight]
              : [],
          ),
        }),
      }));

      const query: SearchFlightsDto = {
        departureAirport: 'CAI',
        arrivalAirport: 'LHR',
        departureDate: pastFlight.departureTimeUtc.toISOString().slice(0, 10),
        adults: 1,
        children: 0,
        infants: 0,
        page: 1,
        sortBy: undefined as any,
        sortOrder: undefined as any,
      };

      const result: any = await service.searchFlights(query);
      expect(result.data).toHaveLength(0);
      const filter = mockFlightModel.find.mock.calls[0][0];
      expect(filter.status).toBe(FlightStatus.SCHEDULED);
      expect(filter.departureTimeUtc.$gt).toBeInstanceOf(Date);
      expect(filter.departureTimeUtc.$gt.getTime()).toBeGreaterThanOrEqual(
        pastFlight.departureTimeUtc.getTime(),
      );
    });
  });
});
