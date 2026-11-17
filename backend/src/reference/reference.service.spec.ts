import { getModelToken } from '@nestjs/mongoose';
import { Test, TestingModule } from '@nestjs/testing';
import { Airport } from './schemas/airport.schema';
import { City } from './schemas/city.schema';
import { Country } from './schemas/country.schema';
import { Attraction } from './schemas/attraction.schema';
import { ReferenceService } from './reference.service';

describe('ReferenceService', () => {
  let service: ReferenceService;
  let airportModel: any;
  let cityModel: any;
  let countryModel: any;
  let attractionModel: any;

  beforeEach(async () => {
    airportModel = {
      find: jest.fn().mockReturnValue({
        sort: () => ({
          lean: () => ({
            exec: jest.fn().mockResolvedValue([
              {
                iataCode: 'CAI',
                name: 'Cairo International Airport',
                cityId: 'cairo',
                countryCode: 'EG',
                timeZone: 'Africa/Cairo',
              },
            ]),
          }),
        }),
      }),
      findOne: jest.fn(),
    };
    cityModel = {
      find: jest.fn().mockReturnValue({
        lean: () => ({
          exec: jest.fn().mockResolvedValue([{ cityId: 'cairo', name: 'Cairo' }]),
        }),
      }),
    };
    countryModel = {
      find: jest.fn().mockReturnValue({
        lean: () => ({
          exec: jest.fn().mockResolvedValue([{ code: 'EG', name: 'Egypt' }]),
        }),
      }),
      distinct: jest.fn().mockReturnValue({
        exec: jest.fn().mockResolvedValue(['USD', 'EGP', 'EUR']),
      }),
    };
    attractionModel = { find: jest.fn() };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ReferenceService,
        { provide: getModelToken(Airport.name), useValue: airportModel },
        { provide: getModelToken(City.name), useValue: cityModel },
        { provide: getModelToken(Country.name), useValue: countryModel },
        { provide: getModelToken(Attraction.name), useValue: attractionModel },
      ],
    }).compile();
    service = module.get(ReferenceService);
  });

  it('returns airports with display city and country fields', async () => {
    await expect(service.getAirports()).resolves.toEqual([
      {
        iataCode: 'CAI',
        name: 'Cairo International Airport',
        city: 'Cairo',
        country: 'Egypt',
        timeZone: 'Africa/Cairo',
      },
    ]);
    expect(cityModel.find).toHaveBeenCalledWith({ cityId: { $in: ['cairo'] } });
    expect(countryModel.find).toHaveBeenCalledWith({ code: { $in: ['EG'] } });
  });

  it('requests airports in ascending IATA-code order', async () => {
    const airports = [
      {
        iataCode: 'ZRH',
        name: 'Zurich Airport',
        cityId: 'zurich',
        countryCode: 'CH',
        timeZone: 'Europe/Zurich',
      },
      {
        iataCode: 'CAI',
        name: 'Cairo International Airport',
        cityId: 'cairo',
        countryCode: 'EG',
        timeZone: 'Africa/Cairo',
      },
    ];
    const sort = jest.fn().mockReturnValue({
      lean: () => ({
        exec: jest.fn().mockResolvedValue(
          [...airports].sort((left, right) =>
            left.iataCode.localeCompare(right.iataCode),
          ),
        ),
      }),
    });
    airportModel.find.mockReturnValue({ sort });

    const result = await service.getAirports();

    expect(sort).toHaveBeenCalledWith({ iataCode: 1 });
    expect(result.map((airport) => airport.iataCode)).toEqual(['CAI', 'ZRH']);
  });

  it('returns sorted distinct supported currencies derived from seeded countries', async () => {
    await expect(service.getCurrencies()).resolves.toEqual(['EGP', 'EUR', 'USD']);
    expect(countryModel.distinct).toHaveBeenCalledWith('currency');
  });
});
