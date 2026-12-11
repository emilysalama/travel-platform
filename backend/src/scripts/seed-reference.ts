
import { config } from 'dotenv';
import mongoose from 'mongoose';
import { setServers } from 'node:dns';
import { readFileSync } from 'fs';
import { join } from 'path';

import { Country, CountrySchema } from '../reference/schemas/country.schema';
import { City, CitySchema } from '../reference/schemas/city.schema';
import { Airport, AirportSchema } from '../reference/schemas/airport.schema';
import {
  Attraction,
  AttractionSchema,
} from '../reference/schemas/attraction.schema';

type CsvRow = Record<string, string>;

export function parseCsvContent(content: string, fileName: string): CsvRow[] {
  const rows: string[][] = [];
  let row: string[] = [];
  let value = '';
  let inQuotes = false;
  let quoteClosed = false;
  const text = content.replace(/^\uFEFF/, '');

  const finishRow = () => {
    row.push(value.trim());
    if (row.some((cell) => cell !== '')) rows.push(row);
    row = [];
    value = '';
    quoteClosed = false;
  };

  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];

    if (inQuotes) {
      if (character === '"') {
        if (text[index + 1] === '"') {
          value += '"';
          index += 1;
        } else {
          inQuotes = false;
          quoteClosed = true;
        }
      } else {
        value += character;
      }
      continue;
    }

    if (quoteClosed) {
      if (character === ',') {
        row.push(value.trim());
        value = '';
        quoteClosed = false;
      } else if (character === '\r' || character === '\n') {
        finishRow();
        if (character === '\r' && text[index + 1] === '\n') index += 1;
      } else if (!/\s/.test(character)) {
        throw new Error(`Unexpected character after a quoted field in ${fileName}.`);
      }
      continue;
    }

    if (character === '"') {
      if (value.length !== 0) {
        throw new Error(`Unexpected quote in an unquoted field in ${fileName}.`);
      }
      inQuotes = true;
    } else if (character === ',') {
      row.push(value.trim());
      value = '';
    } else if (character === '\r' || character === '\n') {
      finishRow();
      if (character === '\r' && text[index + 1] === '\n') index += 1;
    } else {
      value += character;
    }
  }

  if (inQuotes) throw new Error(`Unclosed quoted field in ${fileName}.`);
  if (value !== '' || row.length > 0 || quoteClosed) finishRow();
  if (rows.length < 2) throw new Error(`${fileName} contains no data rows.`);

  const headers = rows[0].map((header) => header.trim());
  if (headers.some((header) => !header)) {
    throw new Error(`${fileName} contains an empty column header.`);
  }
  if (new Set(headers).size !== headers.length) {
    throw new Error(`${fileName} contains duplicate column headers.`);
  }

  return rows.slice(1).map((values, index) => {
    if (values.length !== headers.length) {
      throw new Error(
        `Invalid CSV row ${index + 2} in ${fileName}: expected ${headers.length} columns, received ${values.length}.`,
      );
    }
    return Object.fromEntries(
      headers.map((header, columnIndex) => [header, values[columnIndex]]),
    );
  });
}

export function parseCsv(fileName: string): CsvRow[] {
  const filePath = join(__dirname, '..', 'reference', 'data', fileName);
  return parseCsvContent(readFileSync(filePath, 'utf8'), fileName);
}

export function validateRows(
  rows: CsvRow[],
  requiredHeaders: string[],
  fileName: string,
): void {
  if (rows.length === 0) {
    throw new Error(`${fileName} contains no records.`);
  }

  for (const [index, row] of rows.entries()) {
    for (const header of requiredHeaders) {
      if (!row[header]) {
        throw new Error(
          `Missing "${header}" in ${fileName}, data row ${index + 1}.`,
        );
      }
    }
  }
}

export function validateUniqueIdentifiers(
  rows: CsvRow[],
  idField: string,
  fileName: string,
): void {
  const seen = new Set<string>();
  for (const [index, row] of rows.entries()) {
    const identifier = row[idField]?.trim().toUpperCase();
    if (!identifier) continue;
    if (seen.has(identifier)) {
      throw new Error(
        `Duplicate "${idField}" value "${row[idField]}" in ${fileName}, data row ${index + 1}.`,
      );
    }
    seen.add(identifier);
  }
}

export function validateReferences(
  countries: CsvRow[],
  cities: CsvRow[],
  airports: CsvRow[],
  attractions: CsvRow[],
): void {
  const countryCodes = new Set(countries.map((row) => row.code));
  const cityIds = new Set(cities.map((row) => row.city_id));

  for (const city of cities) {
    if (!countryCodes.has(city.country_code)) {
      throw new Error(
        `City "${city.city_id}" references unknown country "${city.country_code}".`,
      );
    }
  }

  for (const airport of airports) {
    if (!countryCodes.has(airport.country_code)) {
      throw new Error(
        `Airport "${airport.iata_code}" references unknown country "${airport.country_code}".`,
      );
    }

    if (!cityIds.has(airport.city_id)) {
      throw new Error(
        `Airport "${airport.iata_code}" references unknown city "${airport.city_id}".`,
      );
    }

    try {
      new Intl.DateTimeFormat('en-US', {
        timeZone: airport.time_zone,
      });
    } catch {
      throw new Error(
        `Airport "${airport.iata_code}" has an invalid IANA timezone: "${airport.time_zone}".`,
      );
    }
  }

  for (const attraction of attractions) {
    if (!cityIds.has(attraction.city_id)) {
      throw new Error(
        `Attraction "${attraction.attraction_id}" references unknown city "${attraction.city_id}".`,
      );
    }
  }
}

export async function seedCollection(
  model: mongoose.Model<any>,
  rows: CsvRow[],
  idField: string,
  fileName: string,
): Promise<void> {
  const operations = rows.map((row) => ({
    updateOne: {
      filter: { [idField]: row[idField] },
      update: { $set: row },
      upsert: true,
    },
  }));

  const result = await model.bulkWrite(operations, { ordered: true });

  console.log(
    `${fileName}: ${result.upsertedCount} inserted, ${result.modifiedCount} updated, ${result.matchedCount - result.modifiedCount} unchanged.`,
  );
}

const modelOf = <T>(name: string, schema: mongoose.Schema<T>) =>
  (mongoose.models[name] as mongoose.Model<T> | undefined) ?? mongoose.model<T>(name, schema);

/** Validates the CSVs and upserts them; needs an open mongoose connection (also used by seed:eval). */
export async function seedReferenceData(): Promise<void> {
  const countriesCsv = parseCsv('countries.csv');
  const citiesCsv = parseCsv('cities.csv');
  const airportsCsv = parseCsv('airports.csv');
  const attractionsCsv = parseCsv('attractions.csv');

  validateRows(countriesCsv, ['code', 'name', 'currency'], 'countries.csv');

  validateRows(
    citiesCsv,
    ['city_id', 'name', 'country_code'],
    'cities.csv',
  );

  validateRows(
    airportsCsv,
    ['iata_code', 'name', 'city_id', 'country_code', 'time_zone'],
    'airports.csv',
  );

  validateRows(
    attractionsCsv,
    ['attraction_id', 'name', 'city_id'],
    'attractions.csv',
  );

  validateUniqueIdentifiers(countriesCsv, 'code', 'countries.csv');
  validateUniqueIdentifiers(citiesCsv, 'city_id', 'cities.csv');
  validateUniqueIdentifiers(airportsCsv, 'iata_code', 'airports.csv');
  validateUniqueIdentifiers(attractionsCsv, 'attraction_id', 'attractions.csv');

  validateReferences(
    countriesCsv,
    citiesCsv,
    airportsCsv,
    attractionsCsv,
  );

  // Convert CSV headers to the property names defined in Mongoose schemas.
  const countries = countriesCsv;

  const cities = citiesCsv.map((row) => ({
    cityId: row.city_id,
    name: row.name,
    countryCode: row.country_code,
  }));

  const airports = airportsCsv.map((row) => ({
    iataCode: row.iata_code,
    name: row.name,
    cityId: row.city_id,
    countryCode: row.country_code,
    timeZone: row.time_zone,
  }));

  const attractions = attractionsCsv.map((row) => ({
    attractionId: row.attraction_id,
    name: row.name,
    cityId: row.city_id,
  }));

  const CountryModel = modelOf(Country.name, CountrySchema);
  const CityModel = modelOf(City.name, CitySchema);
  const AirportModel = modelOf(Airport.name, AirportSchema);
  const AttractionModel = modelOf(Attraction.name, AttractionSchema);

  // Seed parent records before dependent records.
  await seedCollection(CountryModel, countries, 'code', 'countries.csv');

  await seedCollection(CityModel, cities, 'cityId', 'cities.csv');

  await seedCollection(AirportModel, airports, 'iataCode', 'airports.csv');

  await seedCollection(
    AttractionModel,
    attractions,
    'attractionId',
    'attractions.csv',
  );
}

async function main(): Promise<void> {
  config();

  const uri = process.env.MONGODB_URI;

  if (!uri || !/^mongodb(\+srv)?:\/\//.test(uri)) {
    throw new Error('MONGODB_URI is missing or invalid in backend/.env.');
  }

  // Use the DNS servers verified in the connection test.
  setServers(['8.8.8.8', '8.8.4.4']);

  await mongoose.connect(uri);

  try {
    await seedReferenceData();
    console.log('Reference data seeding completed successfully.');
  } finally {
    await mongoose.disconnect();
  }
}

if (require.main === module) {
  main().catch((error: unknown) => {
    const message =
      error instanceof Error ? error.message : 'Unknown seeding error.';

    console.error(`Reference seeding failed: ${message}`);
    process.exit(1);
  });
}
