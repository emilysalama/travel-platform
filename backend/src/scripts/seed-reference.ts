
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

function parseCsv(fileName: string): CsvRow[] {
  const filePath = join(__dirname, '..', 'reference', 'data', fileName);
  const content = readFileSync(filePath, 'utf8').replace(/^\uFEFF/, '');

  const lines = content.trim().split(/\r?\n/);

  if (lines.length < 2) {
    throw new Error(`${fileName} contains no data rows.`);
  }

  const headers = lines[0].split(',').map((header) => header.trim());

  return lines.slice(1).map((line, index) => {
    const values = line.split(',').map((value) => value.trim());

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

function validateRows(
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

function validateReferences(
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

async function seedCollection(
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

async function main(): Promise<void> {
  config();

  const uri = process.env.MONGODB_URI;

  if (!uri || !/^mongodb(\+srv)?:\/\//.test(uri)) {
    throw new Error('MONGODB_URI is missing or invalid in backend/.env.');
  }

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

  // Use the DNS servers verified in the connection test.
  setServers(['8.8.8.8', '8.8.4.4']);

  await mongoose.connect(uri);

  try {
    const CountryModel = mongoose.model(Country.name, CountrySchema);
    const CityModel = mongoose.model(City.name, CitySchema);
    const AirportModel = mongoose.model(Airport.name, AirportSchema);
    const AttractionModel = mongoose.model(
      Attraction.name,
      AttractionSchema,
    );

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
