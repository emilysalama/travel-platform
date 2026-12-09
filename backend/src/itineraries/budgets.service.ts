import {
  BadRequestException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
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
import { TransportCost } from './schemas/transport-cost.schema';

@Injectable()
export class BudgetsService {
  constructor(
    @InjectModel(BudgetEntry.name)
    private readonly budgetModel: Model<BudgetEntry>,
    @InjectModel(TransportCost.name)
    private readonly transportModel: Model<TransportCost>,
    @InjectModel(ItineraryDay.name)
    private readonly dayModel: Model<ItineraryDay>,
    private readonly itineraries: ItinerariesService,
    private readonly reference: ReferenceService,
    private readonly exchangeRates: ExchangeRatesService,
    @Optional()
    @InjectModel(ItineraryBookingLink.name)
    private readonly bookingLinkModel?: Model<ItineraryBookingLink>,
    @Optional()
    private readonly itineraryBookings?: ItineraryBookingsService,
  ) {}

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
  async getSummary(
    itineraryId: string,
    userId: string,
    targetCurrency: string,
  ) {
    const itinerary = await this.itineraries.getOwnedOrFail(
      itineraryId,
      userId,
    );

    const normalizedTarget = targetCurrency.trim().toUpperCase();

    await this.assertCurrency(normalizedTarget);

    const [budgetEntries, transportCosts, rawLinkedBookings] = await Promise.all([
      this.budgetModel
        .find({ itinerary: itinerary._id })
        .lean(),
      this.transportModel
        .find({ itinerary: itinerary._id })
        .lean(),
      this.bookingLinkModel
        ? this.bookingLinkModel.find({ itinerary: itinerary._id }).lean()
        : Promise.resolve([] as ItineraryBookingLink[]),
    ]);

    const linkedBookings = this.itineraryBookings
      ? await this.itineraryBookings.filterActiveLinks(rawLinkedBookings)
      : rawLinkedBookings;

    const allCosts = [
      ...budgetEntries.map((entry) => ({
        amount: Number(entry.amount),
        currency: entry.currency,
        type: 'budgetEntry',
      })),
      ...transportCosts.map((cost) => ({
        amount: Number(cost.amount),
        currency: cost.currency,
        type: 'transportCost',
      })),
      ...linkedBookings.map((link) => ({
        amount: Number(link.amount),
        currency: link.currency,
        type: 'linkedBooking',
      })),
    ];

    const currencies = [
      ...new Set(
        allCosts
          .map((cost) => cost.currency.toUpperCase())
          .filter((currency) => currency !== normalizedTarget),
      ),
    ];

    if (currencies.length === 0) {
      return {
        itineraryId,
        currency: normalizedTarget,
        total: Number(
          allCosts.reduce((sum, cost) => sum + cost.amount, 0).toFixed(2),
        ),
        budgetEntriesTotal: Number(
          budgetEntries
            .reduce((sum, entry) => sum + Number(entry.amount), 0)
            .toFixed(2),
        ),
        transportCostsTotal: Number(
          transportCosts
            .reduce((sum, cost) => sum + Number(cost.amount), 0)
            .toFixed(2),
        ),
        linkedBookingsTotal: Number(
          linkedBookings
            .reduce((sum, link) => sum + Number(link.amount), 0)
            .toFixed(2),
        ),
        breakdown: [],
        exchangeRateDate: null,
      };
    }

    // Request rates with the target currency as the base.
    // Example: if base is EGP and rate EUR is 0.018,
    // 1 EGP = 0.018 EUR, so EUR amounts are converted to EGP
    // by dividing the EUR amount by 0.018.
    const fxData = await this.exchangeRates.getLatestRates(
      normalizedTarget,
      currencies,
    );

    const breakdown = currencies.map((currency) => {
      const originalTotal = allCosts
        .filter((cost) => cost.currency.toUpperCase() === currency)
        .reduce((sum, cost) => sum + cost.amount, 0);

      const rate = fxData.rates[currency];

      return {
        originalCurrency: currency,
        originalTotal: Number(originalTotal.toFixed(2)),
        exchangeRate: rate,
        convertedTotal: Number((originalTotal / rate).toFixed(2)),
      };
    });

    const targetCurrencyTotal = allCosts
      .filter(
        (cost) => cost.currency.toUpperCase() === normalizedTarget,
      )
      .reduce((sum, cost) => sum + cost.amount, 0);

    const convertedTotal =
      targetCurrencyTotal +
      breakdown.reduce((sum, item) => sum + item.convertedTotal, 0);

    const budgetEntriesTotal = allCosts
      .filter((cost) => cost.type === 'budgetEntry')
      .reduce((sum, cost) => {
        if (cost.currency.toUpperCase() === normalizedTarget) {
          return sum + cost.amount;
        }

        const rate = fxData.rates[cost.currency.toUpperCase()];
        return sum + cost.amount / rate;
      }, 0);

    const transportCostsTotal = allCosts
      .filter((cost) => cost.type === 'transportCost')
      .reduce((sum, cost) => {
        if (cost.currency.toUpperCase() === normalizedTarget) {
          return sum + cost.amount;
        }

        const rate = fxData.rates[cost.currency.toUpperCase()];
        return sum + cost.amount / rate;
      }, 0);

    const linkedBookingsTotal = allCosts
      .filter((cost) => cost.type === 'linkedBooking')
      .reduce((sum, cost) => {
        if (cost.currency.toUpperCase() === normalizedTarget) {
          return sum + cost.amount;
        }

        const rate = fxData.rates[cost.currency.toUpperCase()];
        return sum + cost.amount / rate;
      }, 0);

    return {
      itineraryId,
      currency: normalizedTarget,
      total: Number(convertedTotal.toFixed(2)),
      budgetEntriesTotal: Number(budgetEntriesTotal.toFixed(2)),
      transportCostsTotal: Number(transportCostsTotal.toFixed(2)),
      linkedBookingsTotal: Number(linkedBookingsTotal.toFixed(2)),
      breakdown,
      exchangeRateDate: fxData.date,
    };
  }

  // ---- Budget entries (ITN-14) ----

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

    return this.budgetModel.create({
      ...dto,
      itinerary: itinerary._id,
      day: day._id,
    });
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

    return entry.save();
  }

  async removeEntry(id: string, userId: string) {
    const entry = await this.getOwnedEntry(id, userId);

    await entry.deleteOne();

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

    return this.transportModel.create({
      ...dto,
      itinerary: itinerary._id,
    });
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

    Object.assign(cost, dto);

    return cost.save();
  }

  async removeTransport(id: string, userId: string) {
    const cost = await this.getOwnedTransport(id, userId);

    await cost.deleteOne();

    return { deleted: true };
  }
}