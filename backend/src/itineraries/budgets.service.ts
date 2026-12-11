import {
  BadRequestException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { ReferenceService } from '../reference/reference.service';
import { ExchangeRatesService } from '../exchange-rates/exchange-rates.service';
import { CreateBudgetEntryDto } from './dto/create-budget-entry.dto';
import { CreateTransportCostDto } from './dto/create-transport-cost.dto';
import { UpdateBudgetEntryDto } from './dto/update-budget-entry.dto';
import { UpdateTransportCostDto } from './dto/update-transport-cost.dto';
import { ItinerariesService } from './itineraries.service';
import { ItineraryBookingsService } from './itinerary-bookings.service';
import { BudgetEntry } from './schemas/budget-entry.schema';
import { ItineraryBookingLink } from './schemas/itinerary-booking-link.schema';
import { ItineraryDay } from './schemas/itinerary-day.schema';
import { Activity } from './schemas/activity.schema';
import { PublicItinerariesService } from './public-itineraries.service';
import { UsersService } from '../users/users.service';
import { addDays, groupCities } from './utils/day-dates';
import { TransportCost } from './schemas/transport-cost.schema';

type SummaryCategory =
  | 'food'
  | 'accommodation'
  | 'local_transport'
  | 'activities'
  | 'intercity_transport'
  | 'linked_bookings';

/** PAY-04 platform currency, the default display currency. */
const PLATFORM_CURRENCY = 'EGP';

type SummaryCost = {
  amount: number;
  currency: string;
  category: SummaryCategory;
  day?: string;
};

@Injectable()
export class BudgetsService {
  constructor(
    @InjectModel(BudgetEntry.name)
    private readonly budgetModel: Model<BudgetEntry>,
    @InjectModel(TransportCost.name)
    private readonly transportModel: Model<TransportCost>,
    @InjectModel(ItineraryDay.name)
    private readonly dayModel: Model<ItineraryDay>,
    @InjectModel(Activity.name)
    private readonly activityModel: Model<Activity>,
    private readonly itineraries: ItinerariesService,
    private readonly publicItineraries: PublicItinerariesService,
    private readonly reference: ReferenceService,
    private readonly exchangeRates: ExchangeRatesService,
    @Optional()
    @InjectModel(ItineraryBookingLink.name)
    private readonly bookingLinkModel?: Model<ItineraryBookingLink>,
    @Optional()
    private readonly itineraryBookings?: ItineraryBookingsService,
    @Optional()
    private readonly users?: UsersService,
  ) {}

  /** ITN-18: without a chosen currency, show the user's preferred currency (else the platform's). */
  private async displayCurrency(userId: string, requested?: string) {
    if (requested?.trim()) return requested;
    const preferred = this.users
      ? ((await this.users.getMe(userId).catch(() => null)) as { preferredCurrency?: string } | null)
          ?.preferredCurrency
      : undefined;
    return preferred || PLATFORM_CURRENCY;
  }

  /** Currency codes come from seeded countries, never hardcoded. */
  async assertCurrency(code: string) {
    const supported = await this.reference.getCurrencies();

    if (!supported.includes(code)) {
      throw new BadRequestException(`Unsupported currency code: ${code}`);
    }
  }

  /** Raw entries in their original currencies. */
  async list(itineraryId: string, userId: string) {
    const itinerary = await this.itineraries.getOwnedOrFail(
      itineraryId,
      userId,
    );

    const [budgetEntries, transportCosts] = await Promise.all([
      this.budgetModel
        .find({ itinerary: itinerary._id })
        .sort({ createdAt: 1 })
        .lean(),
      this.transportModel
        .find({ itinerary: itinerary._id })
        .sort({ createdAt: 1 })
        .lean(),
    ]);

    return { budgetEntries, transportCosts };
  }

  /** ITN-18: Convert all itinerary costs into one requested currency. */
  /** ITN-14 / ITN-18: the owner's budget summary in the target currency. */
  async getSummary(
    itineraryId: string,
    userId: string,
    targetCurrency?: string,
  ) {
    const itinerary = await this.itineraries.getOwnedOrFail(
      itineraryId,
      userId,
    );
    const currency = await this.displayCurrency(userId, targetCurrency);
    return this.summarize(itinerary, currency, true);
  }

  /** ITN-21: read-only budget of a public itinerary (no linked bookings). */
  async getPublicSummary(itineraryId: string, targetCurrency?: string) {
    const { itinerary } = await this.publicItineraries.getPublicOrFail(itineraryId);
    return this.summarize(itinerary, targetCurrency?.trim() || PLATFORM_CURRENCY, false);
  }

  /**
   * Converts every cost of the itinerary to one currency and totals it by
   * category (ITN-14), by day (ITN-14) and by city group (ITN-09). Activity
   * costs count under Activities; intercity transport under its travel day.
   */
  private async summarize(
    itinerary: { _id: Types.ObjectId; startDate: Date },
    targetCurrency: string,
    includeLinkedBookings: boolean,
  ) {
    const target = targetCurrency.trim().toUpperCase();
    await this.assertCurrency(target);

    const [days, budgetEntries, activities, transportCosts, rawLinks] =
      await Promise.all([
        this.dayModel.find({ itinerary: itinerary._id }).sort({ order: 1 }).lean(),
        this.budgetModel.find({ itinerary: itinerary._id }).lean(),
        this.activityModel
          .find({ itinerary: itinerary._id, cost: { $gt: 0 } })
          .lean(),
        this.transportModel.find({ itinerary: itinerary._id }).lean(),
        includeLinkedBookings && this.bookingLinkModel
          ? this.bookingLinkModel.find({ itinerary: itinerary._id }).lean()
          : Promise.resolve([] as ItineraryBookingLink[]),
      ]);
    const linkedBookings =
      this.itineraryBookings && rawLinks.length > 0
        ? await this.itineraryBookings.filterActiveLinks(rawLinks)
        : rawLinks;

    const costs: SummaryCost[] = [
      ...budgetEntries.map((e) => ({
        amount: Number(e.amount),
        currency: e.currency.toUpperCase(),
        category: e.category as SummaryCategory,
        day: e.day ? String(e.day) : undefined,
      })),
      ...activities.map((a) => ({
        amount: Number(a.cost),
        currency: (a.currency ?? target).toUpperCase(),
        category: 'activities' as const,
        day: String(a.day),
      })),
      ...transportCosts.map((t) => ({
        amount: Number(t.amount),
        currency: t.currency.toUpperCase(),
        category: 'intercity_transport' as const,
        day: t.day ? String(t.day) : undefined,
      })),
      ...linkedBookings.map((l) => ({
        amount: Number(l.amount),
        currency: l.currency.toUpperCase(),
        category: 'linked_bookings' as const,
        day: l.day ? String(l.day) : undefined,
      })),
    ];

    const foreign = [
      ...new Set(costs.map((c) => c.currency).filter((c) => c !== target)),
    ];
    const fx =
      foreign.length > 0
        ? await this.exchangeRates.getLatestRates(target, foreign)
        : null;
    // 1 target = rate foreign, so foreign / rate = target.
    const toTarget = (amount: number, currency: string) => {
      const code = currency.toUpperCase();
      return code === target ? amount : amount / fx!.rates[code];
    };
    const convert = (c: SummaryCost) => toTarget(c.amount, c.currency);

    const round = (n: number) => Math.round(n * 100) / 100;
    const emptyCategories = (): Record<SummaryCategory, number> => ({
      food: 0,
      accommodation: 0,
      local_transport: 0,
      activities: 0,
      intercity_transport: 0,
      linked_bookings: 0,
    });
    const roundAll = (r: Record<SummaryCategory, number>) =>
      Object.fromEntries(
        Object.entries(r).map(([k, v]) => [k, round(v)]),
      ) as Record<SummaryCategory, number>;

    const byCategory = emptyCategories();
    const dayTotals = new Map(
      days.map((d) => [String(d._id), emptyCategories()]),
    );
    let unassigned = 0;
    for (const cost of costs) {
      const value = convert(cost);
      byCategory[cost.category] += value;
      const perDay = cost.day ? dayTotals.get(cost.day) : undefined;
      if (perDay) perDay[cost.category] += value;
      else unassigned += value;
    }
    const sum = (r: Record<SummaryCategory, number>) =>
      Object.values(r).reduce((a, b) => a + b, 0);

    const byDay = days.map((d) => {
      const cats = dayTotals.get(String(d._id))!;
      return {
        dayId: d._id,
        dayNumber: d.order,
        date: addDays(itinerary.startDate, d.order - 1),
        city: d.city,
        total: round(sum(cats)),
        byCategory: roundAll(cats),
      };
    });
    const cityGroups = groupCities(
      byDay.map((d) => ({ city: d.city, dayNumber: d.dayNumber })),
    ).map((g) => ({
      ...g,
      subtotal: round(
        byDay
          .filter((d) => d.dayNumber >= g.fromDay && d.dayNumber <= g.toDay)
          .reduce((acc, d) => acc + d.total, 0),
      ),
    }));

    const breakdown = foreign.map((currency) => {
      const originalTotal = costs
        .filter((c) => c.currency === currency)
        .reduce((acc, c) => acc + c.amount, 0);
      const rate = fx!.rates[currency];
      return {
        originalCurrency: currency,
        originalTotal: round(originalTotal),
        exchangeRate: rate,
        convertedTotal: round(originalTotal / rate),
      };
    });
    const totalOf = (...cats: SummaryCategory[]) =>
      round(cats.reduce((acc, c) => acc + byCategory[c], 0));

    return {
      itineraryId: String(itinerary._id),
      currency: target,
      total: round(sum(byCategory)),
      byCategory: roundAll(byCategory),
      byDay,
      cityGroups,
      unassignedTotal: round(unassigned),
      budgetEntriesTotal: round(
        budgetEntries.reduce(
          (acc, e) => acc + toTarget(Number(e.amount), e.currency),
          0,
        ),
      ),
      activityCostsTotal: round(
        activities.reduce(
          (acc, a) => acc + toTarget(Number(a.cost), a.currency ?? target),
          0,
        ),
      ),
      transportCostsTotal: totalOf('intercity_transport'),
      linkedBookingsTotal: totalOf('linked_bookings'),
      breakdown,
      exchangeRateDate: fx ? fx.date : null,
      exchangeRatesFromCache: fx ? fx.fromCache : false,
    };
  }

  async addEntry(
    itineraryId: string,
    dayId: string,
    userId: string,
    dto: CreateBudgetEntryDto,
  ) {
    const itinerary = await this.itineraries.getOwnedOrFail(
      itineraryId,
      userId,
    );

    const day = await this.dayModel.findOne({
      _id: dayId,
      itinerary: itinerary._id,
    });

    if (!day) throw new NotFoundException('Day not found');

    await this.assertCurrency(dto.currency);

    const result = await this.budgetModel.create({
      ...dto,
      itinerary: itinerary._id,
      day: day._id,
    });
    await this.itineraries.touch(itinerary._id);
    return result;
  }

  private async getOwnedEntry(id: string, userId: string) {
    const entry = await this.budgetModel.findById(id);

    if (!entry) throw new NotFoundException('Budget entry not found');

    await this.itineraries.getOwnedOrFail(
      String(entry.itinerary),
      userId,
    );

    return entry;
  }

  async updateEntry(
    id: string,
    userId: string,
    dto: UpdateBudgetEntryDto,
  ) {
    const entry = await this.getOwnedEntry(id, userId);

    if (dto.currency) await this.assertCurrency(dto.currency);

    Object.assign(entry, dto);

    const result = await entry.save();
    await this.itineraries.touch(entry.itinerary);
    return result;
  }

  async removeEntry(id: string, userId: string) {
    const entry = await this.getOwnedEntry(id, userId);

    await entry.deleteOne();

    await this.itineraries.touch(entry.itinerary);
    return { deleted: true };
  }

  // ---- Intercity transport costs (ITN-16) ----

  async addTransport(
    itineraryId: string,
    userId: string,
    dto: CreateTransportCostDto,
  ) {
    const itinerary = await this.itineraries.getOwnedOrFail(
      itineraryId,
      userId,
    );

    await this.assertCurrency(dto.currency);
    const day = await this.getDayOf(itinerary._id, dto.dayId);
    const { dayId: _dayId, ...fields } = dto;
    // ITN-16: from/to cities come from the official city list.
    const [from, to] = await Promise.all([
      this.reference.requireCity(dto.fromCity, 'fromCity'),
      this.reference.requireCity(dto.toCity, 'toCity'),
    ]);

    const result = await this.transportModel.create({
      ...fields,
      fromCity: from.name,
      toCity: to.name,
      itinerary: itinerary._id,
      day: day._id,
    });
    await this.itineraries.touch(itinerary._id);
    return result;
  }

  /** ITN-16: a transport cost's day must belong to the same itinerary. */
  private async getDayOf(itineraryId: unknown, dayId: string) {
    const day = await this.dayModel.findOne({ _id: dayId, itinerary: itineraryId });
    if (!day) throw new NotFoundException('Day not found');
    return day;
  }

  private async getOwnedTransport(id: string, userId: string) {
    const cost = await this.transportModel.findById(id);

    if (!cost) throw new NotFoundException('Transport cost not found');

    await this.itineraries.getOwnedOrFail(
      String(cost.itinerary),
      userId,
    );

    return cost;
  }

  async updateTransport(
    id: string,
    userId: string,
    dto: UpdateTransportCostDto,
  ) {
    const cost = await this.getOwnedTransport(id, userId);

    if (dto.currency) await this.assertCurrency(dto.currency);
    const { dayId, ...fields } = dto;
    if (fields.fromCity !== undefined) {
      fields.fromCity = (await this.reference.requireCity(fields.fromCity, 'fromCity')).name;
    }
    if (fields.toCity !== undefined) {
      fields.toCity = (await this.reference.requireCity(fields.toCity, 'toCity')).name;
    }
    if (dayId !== undefined) {
      const day = await this.getDayOf(cost.itinerary, dayId);
      cost.day = day._id;
    }

    Object.assign(cost, fields);

    const result = await cost.save();
    await this.itineraries.touch(cost.itinerary);
    return result;
  }

  async removeTransport(id: string, userId: string) {
    const cost = await this.getOwnedTransport(id, userId);

    await cost.deleteOne();

    await this.itineraries.touch(cost.itinerary);
    return { deleted: true };
  }
}