import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { SearchFlightsDto } from '../dto/search-flights.dto';

describe('SearchFlightsDto validation (FLT-11, FLT-12, FLT-15)', () => {
  it('should accept valid search parameters', async () => {
    const dto = plainToInstance(SearchFlightsDto, {
      departureAirport: 'CAI',
      arrivalAirport: 'LHR',
      departureDate: '2026-12-01',
      adults: 2,
      children: 1,
      infants: 1,
      minPrice: 200,
      maxPrice: 800,
    });
    const errors = await validate(dto);
    expect(errors.length).toBe(0);
  });

  it('should reject when arrival airport is identical to departure airport', async () => {
    const dto = plainToInstance(SearchFlightsDto, {
      departureAirport: 'CAI',
      arrivalAirport: 'CAI',
      departureDate: '2026-12-01',
      adults: 1,
    });
    const errors = await validate(dto);
    expect(errors.some((e) => e.property === 'arrivalAirport')).toBe(true);
  });

  it('should reject when minPrice is greater than maxPrice (FLT-15)', async () => {
    const dto = plainToInstance(SearchFlightsDto, {
      departureAirport: 'CAI',
      arrivalAirport: 'LHR',
      departureDate: '2026-12-01',
      adults: 1,
      minPrice: 500,
      maxPrice: 200,
    });
    const errors = await validate(dto);
    expect(errors.some((e) => e.property === 'maxPrice')).toBe(true);
  });
});
