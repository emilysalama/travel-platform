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

  // The shared mocks above are untyped; these typed views keep the GEN-12 tests lint-clean.
  const countries = () => countryModel as { find: jest.Mock };
  const cities = () => cityModel as { find: jest.Mock };

  /** find().select().sort().lean().exec() chain whose calls the tests can inspect. */
  function listQuery(rows: unknown[]) {
    const chain = {
      select: jest.fn(),
      sort: jest.fn(),
      lean: jest.fn(),
      exec: jest.fn().mockResolvedValue(rows),
    };
    chain.select.mockReturnValue(chain);
    chain.sort.mockReturnValue(chain);
    chain.lean.mockReturnValue(chain);
    return chain;
  }

  it('lists countries by name with only code, name and currency (GEN-12)', async () => {
    const rows = [{ code: 'EG', name: 'Egypt', currency: 'EGP' }];
    const chain = listQuery(rows);
    countries().find.mockReturnValue(chain);

    await expect(service.getCountries()).resolves.toEqual(rows);
    expect(chain.select).toHaveBeenCalledWith('-_id code name currency');
    expect(chain.sort).toHaveBeenCalledWith({ name: 1 });
  });

  it('lists all cities by name with only cityId, name and countryCode (GEN-12)', async () => {
    const rows = [{ cityId: 'cairo', name: 'Cairo', countryCode: 'EG' }];
    const chain = listQuery(rows);
    cities().find.mockReturnValue(chain);

    await expect(service.getCities()).resolves.toEqual(rows);
    expect(cities().find).toHaveBeenCalledWith({});
    expect(chain.select).toHaveBeenCalledWith('-_id cityId name countryCode');
    expect(chain.sort).toHaveBeenCalledWith({ name: 1 });
  });

  it('filters cities by country code when one is given (GEN-12)', async () => {
    cities().find.mockReturnValue(listQuery([]));

    await service.getCities('EG');

    expect(cities().find).toHaveBeenCalledWith({ countryCode: 'EG' });
  });
});
