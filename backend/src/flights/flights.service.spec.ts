import { BadRequestException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getModelToken } from '@nestjs/mongoose';
import { FlightsService } from './flights.service';
import { Airport } from '../reference/schemas/airport.schema';
import { SearchFlightsDto } from './dto/search-flights.dto';

describe('FlightsService', () => {
  let service: FlightsService;
  let mockAirportModel: any;

  beforeEach(async () => {
    mockAirportModel = {
      findOne: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        FlightsService,
        {
          provide: getModelToken(Airport.name),
          useValue: mockAirportModel,
        },
      ],
    }).compile();

    service = module.get<FlightsService>(FlightsService);
  });

  describe('searchFlights airport validation (FLT-02)', () => {
    it('throws BadRequestException if departure airport does not exist', async () => {
      mockAirportModel.findOne.mockImplementation(({ iataCode }: { iataCode: string }) => ({
        lean: () => ({
          exec: jest.fn().mockResolvedValue(iataCode === 'LHR' ? { iataCode: 'LHR' } : null),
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
          exec: jest.fn().mockResolvedValue(iataCode === 'CAI' ? { iataCode: 'CAI' } : null),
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
});
