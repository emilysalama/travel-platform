
import mongoose from 'mongoose';
import { FlightSchema } from './flight.schema';
import { CabinClass } from '../enums/cabin-class.enum';
import { FlightStatus } from '../../common/enums';

const FlightModel =
  mongoose.models.FlightSchemaTest ||
  mongoose.model('FlightSchemaTest', FlightSchema);

const validFlight = {
  flightNumber: 'MS123',
  airlineId: new mongoose.Types.ObjectId(),
  airlineName: 'EgyptAir',
  departureAirport: 'CAI',
  arrivalAirport: 'DXB',
  departureTimeUtc: new Date('2026-12-01T08:00:00Z'),
  departureLocalDate: '2026-12-01',
  arrivalTimeUtc: new Date('2026-12-01T12:00:00Z'),
  status: FlightStatus.SCHEDULED,
  cabins: [
    {
      cabinClass: CabinClass.ECONOMY,
      price: 5000,
      totalSeats: 150,
      availableSeats: 120,
      freeBaggageCount: 1,
      baggageMaxWeightKg: 23,
    },
  ],
  extraBagPrice: 1000,
  maxExtraBagsPerPassenger: 2,
  cancellationPolicy: [
    { daysBeforeDeparture: 7, refundPercentage: 100 },
    { daysBeforeDeparture: 2, refundPercentage: 50 },
  ],
};

async function validateFlight(data: Record<string, any>) {
  const flight = new FlightModel(data);

  try {
    await flight.validate();
    return null;
  } catch (error) {
    return error as mongoose.Error.ValidationError;
  }
}

describe('Flight schema validation', () => {
  it('accepts a valid flight', async () => {
    const error = await validateFlight(validFlight);
    expect(error).toBeNull();
  });

  it('rejects identical departure and arrival airports', async () => {
    const error = await validateFlight({
      ...validFlight,
      arrivalAirport: 'CAI',
    });

    expect(error?.errors.arrivalAirport).toBeDefined();
  });

  it('rejects arrival before departure', async () => {
    const error = await validateFlight({
      ...validFlight,
      arrivalTimeUtc: new Date('2026-12-01T07:00:00Z'),
    });

    expect(error?.errors.arrivalTimeUtc).toBeDefined();
  });

  it('rejects available seats greater than total seats', async () => {
    const error = await validateFlight({
      ...validFlight,
      cabins: [
        {
          ...validFlight.cabins[0],
          availableSeats: 200,
        },
      ],
    });

    expect(error?.message).toContain('Available seats cannot exceed total seats');
  });

  it('rejects duplicate cabin classes', async () => {
    const error = await validateFlight({
      ...validFlight,
      cabins: [
        ...validFlight.cabins,
        { ...validFlight.cabins[0] },
      ],
    });

    expect(error?.errors.cabins).toBeDefined();
  });

  it('rejects a missing flight number', async () => {
    const { flightNumber, ...flightWithoutNumber } = validFlight;

    const error = await validateFlight(flightWithoutNumber);

    expect(error?.errors.flightNumber).toBeDefined();
  });

  it('enforces a unique airline, flight number, and local departure date index', () => {
    const uniqueIndex = FlightSchema.indexes().find(
      ([fields, options]) =>
        Object.keys(fields).join(',') ===
          'airlineId,flightNumber,departureLocalDate' &&
        options.unique === true,
    );
    expect(uniqueIndex).toBeDefined();
  });
});
