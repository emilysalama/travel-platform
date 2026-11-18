import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { ReferenceService } from '../reference/reference.service';
import { CreateBudgetEntryDto } from './dto/create-budget-entry.dto';
import { CreateTransportCostDto } from './dto/create-transport-cost.dto';
import { UpdateBudgetEntryDto } from './dto/update-budget-entry.dto';
import { UpdateTransportCostDto } from './dto/update-transport-cost.dto';
import { ItinerariesService } from './itineraries.service';
import { BudgetEntry } from './schemas/budget-entry.schema';
import { ItineraryDay } from './schemas/itinerary-day.schema';
import { TransportCost } from './schemas/transport-cost.schema';

@Injectable()
export class BudgetsService {
  constructor(
    @InjectModel(BudgetEntry.name) private readonly budgetModel: Model<BudgetEntry>,
    @InjectModel(TransportCost.name) private readonly transportModel: Model<TransportCost>,
    @InjectModel(ItineraryDay.name) private readonly dayModel: Model<ItineraryDay>,
    private readonly itineraries: ItinerariesService,
    private readonly reference: ReferenceService,
  ) {}

  /** Currency codes come from the seeded countries, never hardcoded. */
  async assertCurrency(code: string) {
    const supported = await this.reference.getCurrencies();
    if (!supported.includes(code)) throw new BadRequestException(`Unsupported currency code: ${code}`);
  }

  /** Raw entries in their original currencies. Converted totals come from the budget summary. */
  async list(itineraryId: string, userId: string) {
    const itinerary = await this.itineraries.getOwnedOrFail(itineraryId, userId);
    const [budgetEntries, transportCosts] = await Promise.all([
      this.budgetModel.find({ itinerary: itinerary._id }).sort({ createdAt: 1 }).lean(),
      this.transportModel.find({ itinerary: itinerary._id }).sort({ createdAt: 1 }).lean(),
    ]);
    return { budgetEntries, transportCosts };
  }

  // ---- Budget entries (ITN-14) ----

  async addEntry(itineraryId: string, dayId: string, userId: string, dto: CreateBudgetEntryDto) {
    const itinerary = await this.itineraries.getOwnedOrFail(itineraryId, userId);
    const day = await this.dayModel.findOne({ _id: dayId, itinerary: itinerary._id });
    if (!day) throw new NotFoundException('Day not found');
    await this.assertCurrency(dto.currency);
    return this.budgetModel.create({ ...dto, itinerary: itinerary._id, day: day._id });
  }

  private async getOwnedEntry(id: string, userId: string) {
    const entry = await this.budgetModel.findById(id);
    if (!entry) throw new NotFoundException('Budget entry not found');
    await this.itineraries.getOwnedOrFail(String(entry.itinerary), userId);
    return entry;
  }

  async updateEntry(id: string, userId: string, dto: UpdateBudgetEntryDto) {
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

  async addTransport(itineraryId: string, userId: string, dto: CreateTransportCostDto) {
    const itinerary = await this.itineraries.getOwnedOrFail(itineraryId, userId);
    await this.assertCurrency(dto.currency);
    return this.transportModel.create({ ...dto, itinerary: itinerary._id });
  }

  private async getOwnedTransport(id: string, userId: string) {
    const cost = await this.transportModel.findById(id);
    if (!cost) throw new NotFoundException('Transport cost not found');
    await this.itineraries.getOwnedOrFail(String(cost.itinerary), userId);
    return cost;
  }

  async updateTransport(id: string, userId: string, dto: UpdateTransportCostDto) {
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