import { Injectable, NotFoundException, Optional } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { paginate } from '../common/utils/paginate';
import { ReferenceService } from '../reference/reference.service';
import { CreateItineraryDto } from './dto/create-itinerary.dto';
import { UpdateItineraryDto } from './dto/update-itinerary.dto';
import { Activity } from './schemas/activity.schema';
import { BudgetEntry } from './schemas/budget-entry.schema';
import { ItineraryDay } from './schemas/itinerary-day.schema';
import { Itinerary, ItineraryDocument } from './schemas/itinerary.schema';
import { TransportCost } from './schemas/transport-cost.schema';
import { countriesOf, toItineraryView } from './utils/itinerary-view';

@Injectable()
export class ItinerariesService {
  constructor(
    @InjectModel(Itinerary.name) private readonly itineraryModel: Model<Itinerary>,
    @InjectModel(ItineraryDay.name) private readonly dayModel: Model<ItineraryDay>,
    @InjectModel(Activity.name) private readonly activityModel: Model<Activity>,
    @InjectModel(BudgetEntry.name) private readonly budgetModel: Model<BudgetEntry>,
    @InjectModel(TransportCost.name) private readonly transportModel: Model<TransportCost>,
    @Optional() private readonly reference?: ReferenceService,
  ) {}

  /** ITN-01: countries come from the official list; stored with the official spelling. */
  private async officialCountries(countries: string[]) {
    if (!this.reference) return countries;
    const official = await Promise.all(
      countries.map((c) => this.reference!.requireCountry(c, 'countries')),
    );
    return official.map((c) => c.name);
  }

  /**
   * Shared owner-only helper: reuse in days, activities, budgets, etc.
   * 404 (not 403) so private itineraries do not reveal that they exist.
   */
  async getOwnedOrFail(itineraryId: string, userId: string): Promise<ItineraryDocument> {
    const itinerary = await this.itineraryModel.findById(itineraryId);
    if (!itinerary || !itinerary.owner.equals(userId)) {
      throw new NotFoundException('Itinerary not found');
    }
    return itinerary;
  }

  async create(userId: string, dto: CreateItineraryDto) {
    const itinerary = await this.itineraryModel.create({
      ...dto,
      ...(dto.countries ? { countries: await this.officialCountries(dto.countries) } : {}),
      startDate: new Date(dto.startDate),
      owner: new Types.ObjectId(userId),
    });
    return toItineraryView(itinerary);
  }

  /** ITN-03: my itineraries, most recently updated first, with their number of days. */
  async findMine(userId: string, page: number) {
    const result = await paginate(this.itineraryModel, { owner: new Types.ObjectId(userId) }, page, {
      sort: { updatedAt: -1, _id: -1 },
    });
    const ids = result.data.map((i: any) => i._id);
    const counts = await this.dayModel.aggregate<{ _id: Types.ObjectId; days: number }>([
      { $match: { itinerary: { $in: ids } } },
      { $group: { _id: '$itinerary', days: { $sum: 1 } } },
    ]);
    const daysOf = new Map(counts.map((c) => [String(c._id), c.days]));
    return {
      ...result,
      data: result.data.map((i: any) => ({ ...toItineraryView(i), dayCount: daysOf.get(String(i._id)) ?? 0 })),
    };
  }

  /**
   * ITN-03: a change to a day, activity, budget entry or transport cost counts as
   * an update of the itinerary, so "most recently updated first" stays true.
   */
  async touch(itineraryId: unknown) {
    await this.itineraryModel
      .updateOne({ _id: itineraryId }, { $set: { updatedAt: new Date() } }, { timestamps: false })
      .exec();
  }

  async findOne(id: string, userId: string, isAdmin = false) {
    const itinerary = await this.itineraryModel.findById(id);
    if (!itinerary) throw new NotFoundException('Itinerary not found');
    if (itinerary.owner.equals(userId) || (isAdmin && (itinerary.isPublic || itinerary.isHidden))) {
      return toItineraryView(itinerary);
    }
    throw new NotFoundException('Itinerary not found');
  }

  async update(id: string, userId: string, dto: UpdateItineraryDto) {
    const itinerary = await this.getOwnedOrFail(id, userId);
    const { startDate, countries, ...rest } = dto;
    Object.assign(itinerary, rest);
    if (startDate) itinerary.startDate = new Date(startDate);

    // New writes store `countries` only. A legacy single `country` is migrated on save.
    itinerary.countries = countries ? await this.officialCountries(countries) : countriesOf(itinerary);
    itinerary.set('country', undefined);

    await itinerary.save();
    return toItineraryView(itinerary);
  }

  async remove(id: string, userId: string) {
    const itinerary = await this.getOwnedOrFail(id, userId);
    await this.activityModel.deleteMany({ itinerary: itinerary._id });
    await this.budgetModel.deleteMany({ itinerary: itinerary._id });
    await this.transportModel.deleteMany({ itinerary: itinerary._id });
    await this.dayModel.deleteMany({ itinerary: itinerary._id });
    await itinerary.deleteOne();
    return { deleted: true };
  }
}