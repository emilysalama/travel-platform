import { BadRequestException, NotFoundException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { Types, type Model } from 'mongoose';
import { ReferenceService } from '../reference/reference.service';
import { UploadsService } from '../uploads/uploads.service';
import { ActivitiesService } from './activities.service';
import { BudgetsService } from './budgets.service';
import { DaysService } from './days.service';
import { CreateActivityDto } from './dto/create-activity.dto';
import { CreateDayDto } from './dto/create-day.dto';
import { CreateTransportCostDto } from './dto/create-transport-cost.dto';
import { UpdateDayDto } from './dto/update-day.dto';
import { ItinerariesService } from './itineraries.service';

const itineraryId = new Types.ObjectId();
const startDate = new Date('2027-01-10T00:00:00.000Z');
const owned = {
  getOwnedOrFail: jest.fn(async () => ({ _id: itineraryId, startDate })),
  touch: jest.fn(async () => undefined),
};

/** Official cities: Cairo, Luxor (EG). Returns the official spelling. */
const officialCities = {
  requireCity: jest.fn(async (name: string, field = 'city') => {
    const hit = ['Cairo', 'Luxor'].find((c) => c.toLowerCase() === name.trim().toLowerCase());
    if (!hit) throw new BadRequestException({ message: 'x', errors: [{ field, message: 'x' }] });
    return { cityId: hit.toLowerCase(), name: hit, countryCode: 'EG' };
  }),
  getCurrencies: async () => ['EGP', 'USD'],
} as unknown as ReferenceService;

const errorsOf = async (cls: any, plain: object) =>
  (await validate(plainToInstance(cls, plain) as object)).map((e) => e.property);

describe('ITN-05 day notes', () => {
  let dayModel: any;
  let transportModel: any;
  let budgetModel: any;
  let activityModel: any;
  let service: DaysService;
  let day: any;

  beforeEach(() => {
    day = {
      _id: new Types.ObjectId(),
      itinerary: itineraryId,
      order: 1,
      city: 'Cairo',
      notes: 'Old',
      save: jest.fn(async () => day),
      deleteOne: jest.fn(async () => undefined),
    };
    dayModel = {
      countDocuments: jest.fn(async () => 0),
      updateMany: jest.fn(async () => undefined),
      create: jest.fn(async (doc: any) => ({ _id: new Types.ObjectId(), ...doc })),
      findOne: jest.fn(async () => day),
    };
    transportModel = { deleteMany: jest.fn(async () => undefined) };
    budgetModel = { deleteMany: jest.fn(async () => undefined) };
    activityModel = { deleteMany: jest.fn(async () => undefined) };
    service = new DaysService(
      dayModel as Model<any>,
      activityModel as Model<any>,
      budgetModel as Model<any>,
      transportModel as Model<any>,
      owned as unknown as ItinerariesService,
      officialCities,
    );
  });

  it('stores trimmed notes on a new day and returns them', async () => {
    const view = await service.add(String(itineraryId), 'u1', { city: 'cairo', notes: '  Pyramids  ' });
    expect(dayModel.create.mock.calls[0][0]).toMatchObject({ city: 'Cairo', notes: 'Pyramids' });
    expect(view).toMatchObject({ city: 'Cairo', notes: 'Pyramids', dayNumber: 1 });
  });

  it('updates notes without the city, and an empty string clears them', async () => {
    await service.update(String(itineraryId), String(day._id), 'u1', { notes: 'New' });
    expect(day).toMatchObject({ city: 'Cairo', notes: 'New' });
    await service.update(String(itineraryId), String(day._id), 'u1', { notes: '  ' });
    expect(day.notes).toBeUndefined();
  });

  it('accepts only official cities and stores their official spelling (ITN-05, GEN-12)', async () => {
    await expect(service.add(String(itineraryId), 'u1', { city: 'Atlantis' })).rejects.toThrow(BadRequestException);
    await expect(
      service.update(String(itineraryId), String(day._id), 'u1', { city: 'Prague' }),
    ).rejects.toThrow(BadRequestException);
    await service.update(String(itineraryId), String(day._id), 'u1', { city: 'LUXOR' });
    expect(day.city).toBe('Luxor');
    expect(day.cityId).toBe('luxor');
  });

  it('rejects an update with neither city nor notes', async () => {
    await expect(service.update(String(itineraryId), String(day._id), 'u1', {})).rejects.toThrow(
      BadRequestException,
    );
  });

  it('deleting a day also deletes its transport costs (ITN-07, ITN-16)', async () => {
    await service.remove(String(itineraryId), String(day._id), 'u1');
    expect(transportModel.deleteMany).toHaveBeenCalledWith({ day: day._id });
  });

  it('a day change marks the itinerary as updated (ITN-03)', async () => {
    owned.touch.mockClear();
    await service.update(String(itineraryId), String(day._id), 'u1', { notes: 'x' });
    expect(owned.touch).toHaveBeenCalledWith(itineraryId);
  });

  it('validates notes length in the DTOs', async () => {
    expect(await errorsOf(CreateDayDto, { city: 'Cairo', notes: 'x'.repeat(1001) })).toEqual(['notes']);
    expect(await errorsOf(UpdateDayDto, { notes: 'x'.repeat(1000) })).toEqual([]);
  });
});

describe('ITN-10 activity cost', () => {
  let activityModel: any;
  let dayModel: any;
  let service: ActivitiesService;
  let activity: any;
  const reference = { getCurrencies: jest.fn(async () => ['EGP', 'USD']) };

  beforeEach(() => {
    activity = { itinerary: itineraryId, cost: 700, currency: 'EGP', save: jest.fn(async () => activity) };
    activityModel = {
      countDocuments: jest.fn(async () => 0),
      create: jest.fn(async (doc: any) => doc),
      findById: jest.fn(async () => activity),
    };
    dayModel = { findOne: jest.fn(async () => ({ _id: new Types.ObjectId() })) };
    service = new ActivitiesService(
      activityModel as Model<any>,
      dayModel as Model<any>,
      owned as unknown as ItinerariesService,
      {} as UploadsService,
      reference as unknown as ReferenceService,
    );
  });

  it('creates an activity with a cost and currency', async () => {
    await service.create(String(itineraryId), 'd1', 'u1', { title: 'Karnak', cost: 700, currency: 'egp' });
    expect(activityModel.create.mock.calls[0][0]).toMatchObject({ title: 'Karnak', cost: 700, currency: 'EGP' });
  });

  it('creates an activity without a cost', async () => {
    await service.create(String(itineraryId), 'd1', 'u1', { title: 'Walk' });
    const doc = activityModel.create.mock.calls[0][0];
    expect(doc.cost).toBeUndefined();
    expect(doc.currency).toBeUndefined();
  });

  it('rejects an unsupported currency', async () => {
    await expect(
      service.create(String(itineraryId), 'd1', 'u1', { title: 'X', cost: 5, currency: 'XYZ' }),
    ).rejects.toThrow(BadRequestException);
  });

  it('keeps the currency when only the cost changes, and null removes the cost', async () => {
    await service.update('a1', 'u1', { cost: 50 });
    expect(activity).toMatchObject({ cost: 50, currency: 'EGP' });
    await service.update('a1', 'u1', { cost: null });
    expect(activity.cost).toBeUndefined();
    expect(activity.currency).toBeUndefined();
  });

  it('requires a currency when a cost is set (DTO)', async () => {
    expect(await errorsOf(CreateActivityDto, { title: 'X', cost: 10 })).toEqual(['currency']);
    expect(await errorsOf(CreateActivityDto, { title: 'X', cost: -1, currency: 'EGP' })).toEqual(['cost']);
    expect(await errorsOf(CreateActivityDto, { title: 'X' })).toEqual([]);
  });
});

describe('ITN-16 transport cost day', () => {
  const dayId = new Types.ObjectId();
  let transportModel: any;
  let dayModel: any;
  let service: BudgetsService;

  beforeEach(() => {
    transportModel = { create: jest.fn(async (doc: any) => doc) };
    dayModel = {
      findOne: jest.fn(async (q: any) => (String(q._id) === String(dayId) ? { _id: dayId } : null)),
    };
    service = new BudgetsService(
      {} as Model<any>,
      transportModel as Model<any>,
      dayModel as Model<any>,
      {} as Model<any>,
      owned as unknown as ItinerariesService,
      {} as any,
      officialCities,
      {} as any,
    );
  });

  it('stores the day of the trip', async () => {
    await service.addTransport(String(itineraryId), 'u1', {
      dayId: String(dayId),
      fromCity: 'Cairo',
      toCity: 'Luxor',
      mode: 'train',
      amount: 1000,
      currency: 'EGP',
    });
    const doc = transportModel.create.mock.calls[0][0];
    expect(doc.day).toEqual(dayId);
    expect(doc.dayId).toBeUndefined();
    expect(dayModel.findOne).toHaveBeenCalledWith({ _id: String(dayId), itinerary: itineraryId });
  });

  it('rejects transport cities outside the official list on the right field', async () => {
    await expect(
      service.addTransport(String(itineraryId), 'u1', {
        dayId: String(dayId),
        fromCity: 'Cairo',
        toCity: 'Gotham',
        amount: 1,
        currency: 'EGP',
      }),
    ).rejects.toMatchObject({ response: { errors: [{ field: 'toCity' }] } });
  });

  it('rejects a day from another itinerary', async () => {
    await expect(
      service.addTransport(String(itineraryId), 'u1', {
        dayId: String(new Types.ObjectId()),
        fromCity: 'Cairo',
        toCity: 'Luxor',
        amount: 1,
        currency: 'EGP',
      }),
    ).rejects.toThrow(NotFoundException);
  });

  it('requires dayId in the DTO', async () => {
    expect(
      await errorsOf(CreateTransportCostDto, { fromCity: 'Cairo', toCity: 'Luxor', amount: 1, currency: 'EGP' }),
    ).toEqual(['dayId']);
  });
});
