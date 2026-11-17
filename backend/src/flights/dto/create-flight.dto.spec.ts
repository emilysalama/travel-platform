import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateFlightDto } from './create-flight.dto';

describe('CreateFlightDto', () => {
  it('normalizes flight number and airport codes', async () => {
    const dto = plainToInstance(CreateFlightDto, {
      flightNumber: ' ms 123 ',
      departureAirport: ' cai ',
      arrivalAirport: ' lhr ',
      departureLocalDateTime: '2028-12-01T08:30',
      arrivalLocalDateTime: '2028-12-01T12:30',
    });

    expect(await validate(dto)).toHaveLength(0);
    expect(dto).toMatchObject({
      flightNumber: 'MS 123',
      departureAirport: 'CAI',
      arrivalAirport: 'LHR',
    });
  });

  it('rejects input times with a client-supplied timezone offset', async () => {
    const dto = plainToInstance(CreateFlightDto, {
      flightNumber: 'MS 123',
      departureAirport: 'CAI',
      arrivalAirport: 'LHR',
      departureLocalDateTime: '2028-12-01T08:30Z',
      arrivalLocalDateTime: '2028-12-01T12:30+01:00',
    });

    expect((await validate(dto)).map((error) => error.property)).toEqual(
      expect.arrayContaining(['departureLocalDateTime', 'arrivalLocalDateTime']),
    );
  });

  it('rejects client-supplied airline identifiers', async () => {
    const dto = plainToInstance(CreateFlightDto, {
      flightNumber: 'MS 123',
      departureAirport: 'CAI',
      arrivalAirport: 'LHR',
      departureLocalDateTime: '2028-12-01T08:30',
      arrivalLocalDateTime: '2028-12-01T12:30',
      airlineId: 'someone-else',
    });

    expect(
      (await validate(dto, { whitelist: true, forbidNonWhitelisted: true })).map(
        (error) => error.property,
      ),
    ).toContain('airlineId');
  });
});
