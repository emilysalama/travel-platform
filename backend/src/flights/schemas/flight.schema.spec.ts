import mongoose, { Model } from 'mongoose';
import { Flight, FlightSchema } from './flight.schema';
import { CabinClass } from '../enums/cabin-class.enum';
import { FlightStatus } from '../../common/enums';

const FlightModel =
  (mongoose.models.FlightSchemaTest as Model<Flight> | undefined) ??
  mongoose.model<Flight>('FlightSchemaTest', FlightSchema);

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

async function validateFlight(data: Record<string, unknown>) {
  const flight = new FlightModel(data);

  try {
    await flight.validate();
    return null;
  } catch (error) {
    return error as mongoose.Error.ValidationError;
  }
}

function mockBaggagePolicyLookup(existingPolicy: {
  extraBagPrice: number;
  maxExtraBagsPerPassenger: number;
}) {
  const lookupQuery = {
    select: jest.fn().mockReturnThis(),
    lean: jest.fn().mockReturnThis(),
    exec: jest.fn().mockResolvedValue(existingPolicy),
  } as unknown as ReturnType<typeof FlightModel.findOne>;
  const lookup = jest
    .spyOn(FlightModel, 'findOne')
    .mockReturnValue(lookupQuery);

  const writeResult = { value: null } as unknown as Awaited<
    ReturnType<typeof FlightModel.collection.findOneAndUpdate>
  >;

  const write = jest
    .spyOn(FlightModel.collection, 'findOneAndUpdate')
    .mockResolvedValue(writeResult);

  return { lookup, write };
}

describe('Flight schema validation', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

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

    expect(error?.message).toContain(
      'Available seats cannot exceed total seats',
    );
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
  it('requires an integer extra-bag limit', async () => {
    const fractionalBagLimit = await validateFlight({
      ...validFlight,
      maxExtraBagsPerPassenger: 1.5,
    });

    expect(fractionalBagLimit?.message).toContain(
      'Maximum extra bags must be a nonnegative whole number',
    );
  });

  it('validates the extra-bag price and enabled-bag limit as a pair', async () => {
    const disabled = await validateFlight({
      ...validFlight,
      extraBagPrice: 0,
      maxExtraBagsPerPassenger: 0,
    });
    const enabled = await validateFlight({
      ...validFlight,
      extraBagPrice: 1,
      maxExtraBagsPerPassenger: 1,
    });
    const enabledWithoutPrice = await validateFlight({
      ...validFlight,
      extraBagPrice: 0,
      maxExtraBagsPerPassenger: 1,
    });
    const negativePrice = await validateFlight({
      ...validFlight,
      extraBagPrice: -1,
      maxExtraBagsPerPassenger: 0,
    });

    expect(disabled).toBeNull();
    expect(enabled).toBeNull();
    expect(enabledWithoutPrice?.errors.extraBagPrice).toBeDefined();
    expect(negativePrice?.errors.extraBagPrice).toBeDefined();
  });

  it('rejects an invalid extra-bag price and limit pair in query updates', async () => {
    await expect(
      FlightModel.findOneAndUpdate(
        { _id: new mongoose.Types.ObjectId() },
        { $set: { extraBagPrice: 0, maxExtraBagsPerPassenger: 2 } },
        { runValidators: true },
      ).exec(),
    ).rejects.toThrow('Extra-bag price must be nonnegative');

    await expect(
      FlightModel.findOneAndUpdate(
        { _id: new mongoose.Types.ObjectId() },
        { $set: { extraBagPrice: -1, maxExtraBagsPerPassenger: 0 } },
        { runValidators: true },
      ).exec(),
    ).rejects.toThrow('Extra-bag price must be nonnegative');
  });

  it('accepts disabled and enabled extra-bag policies in query updates', async () => {
    const write = jest
      .spyOn(FlightModel.collection, 'findOneAndUpdate')
      .mockResolvedValue({ value: null } as unknown as Awaited<
        ReturnType<typeof FlightModel.collection.findOneAndUpdate>
      >);

    try {
      await expect(
        FlightModel.findOneAndUpdate(
          { _id: new mongoose.Types.ObjectId() },
          { $set: { extraBagPrice: 0, maxExtraBagsPerPassenger: 0 } },
          { runValidators: true },
        ).exec(),
      ).resolves.toBeDefined();

      await expect(
        FlightModel.findOneAndUpdate(
          { _id: new mongoose.Types.ObjectId() },
          { $set: { extraBagPrice: 10, maxExtraBagsPerPassenger: 2 } },
          { runValidators: true },
        ).exec(),
      ).resolves.toBeDefined();
      expect(write).toHaveBeenCalledTimes(2);
    } finally {
      write.mockRestore();
    }
  });

  it('rejects enabling extra bags with a partial update when the existing price is zero', async () => {
    const { lookup, write } = mockBaggagePolicyLookup({
      extraBagPrice: 0,
      maxExtraBagsPerPassenger: 0,
    });

    await expect(
      FlightModel.findOneAndUpdate(
        { _id: new mongoose.Types.ObjectId() },
        { $set: { maxExtraBagsPerPassenger: 1 } },
        { runValidators: true },
      ).exec(),
    ).rejects.toThrow('Extra-bag price must be nonnegative');

    expect(lookup).toHaveBeenCalledTimes(1);
    expect(write).not.toHaveBeenCalled();
  });

  it('rejects zeroing the price with a partial update when extra bags are already enabled', async () => {
    const { lookup, write } = mockBaggagePolicyLookup({
      extraBagPrice: 10,
      maxExtraBagsPerPassenger: 2,
    });

    await expect(
      FlightModel.findOneAndUpdate(
        { _id: new mongoose.Types.ObjectId() },
        { $set: { extraBagPrice: 0 } },
        { runValidators: true },
      ).exec(),
    ).rejects.toThrow('Extra-bag price must be nonnegative');

    expect(lookup).toHaveBeenCalledTimes(1);
    expect(write).not.toHaveBeenCalled();
  });

  it('allows a positive price partial update while the existing maximum remains zero', async () => {
    const { lookup, write } = mockBaggagePolicyLookup({
      extraBagPrice: 0,
      maxExtraBagsPerPassenger: 0,
    });

    await expect(
      FlightModel.findOneAndUpdate(
        { _id: new mongoose.Types.ObjectId() },
        { $set: { extraBagPrice: 5 } },
        { runValidators: true },
      ).exec(),
    ).resolves.toBeDefined();

    expect(lookup).toHaveBeenCalledTimes(1);
    expect(write).toHaveBeenCalledTimes(1);
  });

  it('allows changing the maximum with a partial update while the existing price is positive', async () => {
    const { lookup, write } = mockBaggagePolicyLookup({
      extraBagPrice: 10,
      maxExtraBagsPerPassenger: 2,
    });

    await expect(
      FlightModel.findOneAndUpdate(
        { _id: new mongoose.Types.ObjectId() },
        { $set: { maxExtraBagsPerPassenger: 3 } },
        { runValidators: true },
      ).exec(),
    ).resolves.toBeDefined();

    expect(lookup).toHaveBeenCalledTimes(1);
    expect(write).toHaveBeenCalledTimes(1);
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
