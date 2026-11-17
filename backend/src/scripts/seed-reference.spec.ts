import {
  parseCsv,
  parseCsvContent,
  seedCollection,
  validateReferences,
  validateRows,
  validateUniqueIdentifiers,
} from './seed-reference';

describe('reference data seeding helpers', () => {
  it('parses quoted commas and escaped quotes without changing field text', () => {
    expect(
      parseCsvContent(
        'id,name\r\n1,"Museum, Main Hall"\r\n2,"The ""Old"" Gate"\r\n',
        'fixture.csv',
      ),
    ).toEqual([
      { id: '1', name: 'Museum, Main Hall' },
      { id: '2', name: 'The "Old" Gate' },
    ]);
  });

  it('rejects malformed quotes and rows with the wrong number of columns', () => {
    expect(() => parseCsvContent('id,name\n1,"unclosed\n', 'bad.csv')).toThrow(
      'Unclosed quoted field',
    );
    expect(() => parseCsvContent('id,name\n1\n', 'bad.csv')).toThrow(
      'expected 2 columns, received 1',
    );
  });

  it('loads and validates the supplied countries, cities, airports, and attractions', () => {
    const countries = parseCsv('countries.csv');
    const cities = parseCsv('cities.csv');
    const airports = parseCsv('airports.csv');
    const attractions = parseCsv('attractions.csv');

    validateRows(countries, ['code', 'name', 'currency'], 'countries.csv');
    validateRows(cities, ['city_id', 'name', 'country_code'], 'cities.csv');
    validateRows(
      airports,
      ['iata_code', 'name', 'city_id', 'country_code', 'time_zone'],
      'airports.csv',
    );
    validateRows(attractions, ['attraction_id', 'name', 'city_id'], 'attractions.csv');
    validateUniqueIdentifiers(countries, 'code', 'countries.csv');
    validateUniqueIdentifiers(cities, 'city_id', 'cities.csv');
    validateUniqueIdentifiers(airports, 'iata_code', 'airports.csv');
    validateUniqueIdentifiers(attractions, 'attraction_id', 'attractions.csv');
    validateReferences(countries, cities, airports, attractions);

    expect(airports.map((airport) => airport.iata_code)).toContain('CAI');
    expect(attractions.find((item) => item.attraction_id === 'att-8')?.name).toBe(
      'Römerberg',
    );
  });

  it('rejects duplicate identifiers case-insensitively', () => {
    expect(() =>
      validateUniqueIdentifiers(
        [{ code: 'EG' }, { code: 'eg' }],
        'code',
        'countries.csv',
      ),
    ).toThrow('Duplicate "code"');
  });

  it('rejects a city that references a country absent from the country dataset', () => {
    expect(() =>
      validateReferences(
        [{ code: 'EG' }],
        [{ city_id: 'cairo', country_code: 'XX' }],
        [],
        [],
      ),
    ).toThrow('references unknown country "XX"');
  });

  it('builds idempotent upsert operations without connecting to MongoDB', async () => {
    const bulkWrite = jest.fn().mockResolvedValue({
      upsertedCount: 1,
      modifiedCount: 0,
      matchedCount: 0,
    });
    const log = jest.spyOn(console, 'log').mockImplementation(() => undefined);

    try {
      await seedCollection(
        { bulkWrite } as any,
        [{ code: 'EG', name: 'Egypt', currency: 'EGP' }],
        'code',
        'countries.csv',
      );
    } finally {
      log.mockRestore();
    }

    expect(bulkWrite).toHaveBeenCalledWith(
      [
        {
          updateOne: {
            filter: { code: 'EG' },
            update: { $set: { code: 'EG', name: 'Egypt', currency: 'EGP' } },
            upsert: true,
          },
        },
      ],
      { ordered: true },
    );
  });
});
