import { BadRequestException } from '@nestjs/common';
import { localAirportTimeToUtc } from './local-time';

describe('localAirportTimeToUtc', () => {
  it('converts local wall time in UTC', () => {
    expect(
      localAirportTimeToUtc('2028-12-01T08:30', 'UTC').toISOString(),
    ).toBe('2028-12-01T08:30:00.000Z');
  });

  it('applies the airport time-zone offset', () => {
    expect(
      localAirportTimeToUtc('2028-12-01T13:00', 'Etc/GMT-2').toISOString(),
    ).toBe('2028-12-01T11:00:00.000Z');
  });

  it('rejects an invalid calendar date', () => {
    expect(() => localAirportTimeToUtc('2028-02-30T08:00', 'UTC')).toThrow(
      BadRequestException,
    );
  });

  it('rejects a nonexistent local time during a daylight-saving gap', () => {
    expect(() =>
      localAirportTimeToUtc('2024-03-10T02:30', 'America/New_York'),
    ).toThrow(BadRequestException);
  });

  it('rejects an ambiguous local time during a daylight-saving overlap', () => {
    expect(() =>
      localAirportTimeToUtc('2024-11-03T01:30', 'America/New_York'),
    ).toThrow(BadRequestException);
  });
});
