import { BadRequestException } from '@nestjs/common';
import { Types, type Model } from 'mongoose';
import { ExchangeRatesService } from '../exchange-rates/exchange-rates.service';
import { ReferenceService } from '../reference/reference.service';
import { UsersService } from '../users/users.service';
import { BudgetsService } from './budgets.service';
import { ItinerariesService } from './itineraries.service';
import { PublicItinerariesService } from './public-itineraries.service';

const found = (rows: unknown[]) => ({
  sort: () => ({ lean: async () => rows }),
  lean: async () => rows,
});

describe('ITN-14 / ITN-09 budget summary', () => {
  const itineraryId = new Types.ObjectId();
  const startDate = new Date('2027-01-10T00:00:00.000Z');
  const d1 = { _id: new Types.ObjectId(), order: 1, city: 'Cairo' };
  const d2 = { _id: new Types.ObjectId(), order: 2, city: 'Cairo' };
  const d3 = { _id: new Types.ObjectId(), order: 3, city: 'Luxor' };
  let rows: Record<string, unknown[]>;
  let fx: { getLatestRates: jest.Mock };
  let publicItineraries: { getPublicOrFail: jest.Mock };
  let service: BudgetsService;

  const model = (name: string) =>
    ({ find: jest.fn(() => found(rows[name] ?? [])) }) as unknown as Model<any>;

  beforeEach(() => {
    rows = { days: [d1, d2, d3] };
    fx = {
      getLatestRates: jest.fn(async () => ({
        success: true,
        base: 'EGP',
        date: '2026-12-11',
        rates: { USD: 0.02 },
        fromCache: false,
      })),
    };
    publicItineraries = {
      getPublicOrFail: jest.fn(async () => ({ itinerary: { _id: itineraryId, startDate } })),
    };
    service = new BudgetsService(
      model('entries'),
      model('transport'),
      model('days'),
      model('activities'),
      { getOwnedOrFail: async () => ({ _id: itineraryId, startDate }) } as unknown as ItinerariesService,
      publicItineraries as unknown as PublicItinerariesService,
      { getCurrencies: async () => ['EGP', 'USD'] } as unknown as ReferenceService,
      fx as unknown as ExchangeRatesService,
      model('links'),
      undefined,
      { getMe: async () => ({ preferredCurrency: 'USD' }) } as any,
    );
  });

  it('defaults to the user\'s preferred currency when none is chosen (ITN-18)', async () => {
    rows.entries = [{ category: 'food', amount: 1, currency: 'USD', day: d1._id }];
    const s = await service.getSummary(String(itineraryId), 'u1');
    expect(s.currency).toBe('USD');
    expect(s.total).toBe(1);
    expect(fx.getLatestRates).not.toHaveBeenCalled();
  });

  it('the public budget defaults to EGP', async () => {
    rows.entries = [{ category: 'food', amount: 100, currency: 'EGP', day: d1._id }];
    const s = await service.getPublicSummary(String(itineraryId));
    expect(s.currency).toBe('EGP');
  });

  it('totals the I4 itinerary (all EGP) by category, by day and by city group, with no FX call', async () => {
    rows.entries = [
      { category: 'food', amount: 500, currency: 'EGP', day: d1._id },
      { category: 'accommodation', amount: 2000, currency: 'EGP', day: d1._id },
      { category: 'local_transport', amount: 300, currency: 'EGP', day: d2._id },
    ];
    rows.activities = [{ cost: 700, currency: 'EGP', day: d2._id }];
    rows.transport = [{ amount: 1000, currency: 'EGP', day: d3._id }];

    const s = await service.getSummary(String(itineraryId), 'u1', 'egp');

    expect(fx.getLatestRates).not.toHaveBeenCalled();
    expect(s.currency).toBe('EGP');
    expect(s.total).toBe(4500);
    expect(s.byCategory).toEqual({
      food: 500,
      accommodation: 2000,
      local_transport: 300,
      activities: 700,
      intercity_transport: 1000,
      linked_bookings: 0,
    });
    expect(s.byDay.map((d) => [d.dayNumber, d.city, d.total])).toEqual([
      [1, 'Cairo', 2500],
      [2, 'Cairo', 1000],
      [3, 'Luxor', 1000],
    ]);
    expect(s.byDay[1].byCategory).toMatchObject({ local_transport: 300, activities: 700 });
    expect(s.byDay[2].date.toISOString()).toBe('2027-01-12T00:00:00.000Z');
    expect(s.cityGroups).toEqual([
      { city: 'Cairo', fromDay: 1, toDay: 2, dayCount: 2, subtotal: 3500 },
      { city: 'Luxor', fromDay: 3, toDay: 3, dayCount: 1, subtotal: 1000 },
    ]);
    expect(s).toMatchObject({
      budgetEntriesTotal: 2800,
      activityCostsTotal: 700,
      transportCostsTotal: 1000,
      unassignedTotal: 0,
      breakdown: [],
      exchangeRateDate: null,
    });
  });

  it('converts the I5 itinerary (food 1,000 EGP + activity 50 USD) with the cached rate date', async () => {
    rows.entries = [{ category: 'food', amount: 1000, currency: 'EGP', day: d1._id }];
    rows.activities = [{ cost: 50, currency: 'USD', day: d1._id }];

    const s = await service.getSummary(String(itineraryId), 'u1', 'EGP');

    expect(fx.getLatestRates).toHaveBeenCalledWith('EGP', ['USD']);
    expect(s.total).toBe(3500);
    expect(s.byCategory.activities).toBe(2500);
    expect(s.breakdown).toEqual([
      { originalCurrency: 'USD', originalTotal: 50, exchangeRate: 0.02, convertedTotal: 2500 },
    ]);
    expect(s.exchangeRateDate).toBe('2026-12-11');
    expect(s.exchangeRatesFromCache).toBe(false);
  });

  it('keeps costs without a day in the total as unassigned', async () => {
    rows.transport = [{ amount: 400, currency: 'EGP' }];
    const s = await service.getSummary(String(itineraryId), 'u1', 'EGP');
    expect(s.total).toBe(400);
    expect(s.unassignedTotal).toBe(400);
    expect(s.byDay.every((d) => d.total === 0)).toBe(true);
  });

  it('rejects an unsupported currency', async () => {
    await expect(service.getSummary(String(itineraryId), 'u1', 'XYZ')).rejects.toThrow(BadRequestException);
  });

  it('public summary uses the public itinerary and never reads linked bookings', async () => {
    rows.links = [{ amount: 9999, currency: 'EGP', day: d1._id, bookingType: 'flight', bookingId: new Types.ObjectId() }];
    rows.entries = [{ category: 'food', amount: 100, currency: 'EGP', day: d1._id }];
    const s = await service.getPublicSummary(String(itineraryId), 'EGP');
    expect(publicItineraries.getPublicOrFail).toHaveBeenCalledWith(String(itineraryId));
    expect(s.total).toBe(100);
    expect(s.byCategory.linked_bookings).toBe(0);
  });
});

describe('ITN-21 public search filters and view', () => {
  const owner = { _id: new Types.ObjectId(), name: 'Nour', status: 'active' };
  let itineraryModel: any;
  let dayModel: any;
  let activityModel: any;
  let userModel: any;
  let service: PublicItinerariesService;
  const itinerary = {
    _id: new Types.ObjectId(),
    title: 'Nile trip',
    countries: ['Egypt'],
    startDate: new Date('2027-01-10T00:00:00.000Z'),
    isPublic: true,
    owner: owner._id,
  };

  beforeEach(() => {
    itineraryModel = {
      findById: jest.fn(() => ({ lean: async () => itinerary })),
      find: jest.fn(() => ({
        sort: () => ({ skip: () => ({ limit: () => ({ select: () => ({ populate: () => ({ lean: async () => [] }) }) }) }) }),
      })),
      countDocuments: jest.fn(async () => 0),
    };
    dayModel = {
      distinct: jest.fn(async () => [itinerary._id]),
      aggregate: jest.fn(async () => []),
      find: jest.fn(() => ({
        sort: () => ({ lean: async () => [{ _id: new Types.ObjectId(), order: 1, city: 'Luxor', notes: 'Karnak' }] }),
      })),
    };
    activityModel = {
      find: jest.fn(() => ({ sort: () => ({ lean: async () => [] }) })),
    };
    userModel = { findById: jest.fn(() => ({ select: () => ({ lean: async () => owner }) })) };
    service = new PublicItinerariesService(
      itineraryModel,
      dayModel,
      activityModel,
      {} as any,
      {} as any,
      userModel,
      { deactivatedUserIds: async () => [] } as unknown as UsersService,
    );
  });

  it('rejects minDays greater than maxDays with a field error', async () => {
    await expect(service.search({ minDays: 5, maxDays: 2 } as any)).rejects.toMatchObject({
      response: { errors: [{ field: 'minDays' }] },
    });
  });

  it('matches the keyword against city names too, and filters by city and number of days', async () => {
    await service.search({ q: 'lux', city: 'Luxor', minDays: 3, maxDays: 5 } as any).catch(() => undefined);
    expect(dayModel.distinct.mock.calls[0][1].city.test('Luxor')).toBe(true);
    expect(dayModel.distinct.mock.calls[1][1].city.test('LUXOR')).toBe(true);
    expect(dayModel.distinct.mock.calls[1][1].city.test('Luxor East')).toBe(false);
    expect(dayModel.aggregate.mock.calls[0][0][1]).toEqual({ $match: { days: { $gte: 3, $lte: 5 } } });
  });

  it('public view includes day notes and activity images and cost', async () => {
    const dayId = new Types.ObjectId();
    dayModel.find = jest.fn(() => ({
      sort: () => ({ lean: async () => [{ _id: dayId, order: 1, city: 'Luxor', notes: 'Karnak' }] }),
    }));
    activityModel.find = jest.fn(() => ({
      sort: () => ({
        lean: async () => [
          { _id: new Types.ObjectId(), day: dayId, title: 'Temple', images: ['/api/uploads/images/a.jpg'], cost: 700, currency: 'EGP' },
        ],
      }),
    }));
    const view = await service.findPublic(String(itinerary._id));
    expect(view.days[0]).toMatchObject({ city: 'Luxor', notes: 'Karnak' });
    expect(view.days[0].activities[0]).toMatchObject({
      title: 'Temple',
      images: ['/api/uploads/images/a.jpg'],
      cost: 700,
      currency: 'EGP',
    });
  });
});
