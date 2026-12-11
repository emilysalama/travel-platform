import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { AccountStatus } from '../common/enums';
import { paginate } from '../common/utils/paginate';
import { User } from '../users/schemas/user.schema';
import { publicUserName } from '../users/user-display';
import { UsersService } from '../users/users.service';
import { PublicSearchQueryDto } from './dto/public-search-query.dto';
import { Activity } from './schemas/activity.schema';
import { BudgetEntry } from './schemas/budget-entry.schema';
import { ItineraryDay } from './schemas/itinerary-day.schema';
import { Itinerary } from './schemas/itinerary.schema';
import { TransportCost } from './schemas/transport-cost.schema';
import { addDays, groupCities } from './utils/day-dates';
import { countriesOf } from './utils/itinerary-view';

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

@Injectable()
export class PublicItinerariesService {
  constructor(
    @InjectModel(Itinerary.name) private readonly itineraryModel: Model<Itinerary>,
    @InjectModel(ItineraryDay.name) private readonly dayModel: Model<ItineraryDay>,
    @InjectModel(Activity.name) private readonly activityModel: Model<Activity>,
    @InjectModel(BudgetEntry.name) private readonly budgetModel: Model<BudgetEntry>,
    @InjectModel(TransportCost.name) private readonly transportModel: Model<TransportCost>,
    @InjectModel(User.name) private readonly userModel: Model<User>,
    private readonly users: UsersService,
  ) {}

  /** ITN-20: public search. Hides private and hidden itineraries and deactivated owners. */
  async search(query: PublicSearchQueryDto) {
    const deactivated = await this.users.deactivatedUserIds();
    const filter: Record<string, any> = {
      isPublic: true,
      isHidden: { $ne: true },
      owner: { $nin: deactivated },
    };

    if (query.minDays != null && query.maxDays != null && query.minDays > query.maxDays) {
      throw new BadRequestException({
        message: 'Minimum days cannot be more than maximum days',
        errors: [{ field: 'minDays', message: 'Minimum days cannot be more than maximum days' }],
      });
    }

    // Each condition also checks the legacy single `country`, so older itineraries still match (ITN-01).
    const conditions: Record<string, any>[] = [];
    if (query.q) {
      const rx = new RegExp(escapeRegex(query.q), 'i');
      const inCity = await this.dayModel.distinct('itinerary', { city: rx });
      conditions.push({
        $or: [{ title: rx }, { countries: rx }, { country: rx }, { _id: { $in: inCity } }],
      });
    }
    if (query.country) {
      const exact = new RegExp(`^${escapeRegex(query.country)}$`, 'i');
      conditions.push({ $or: [{ countries: exact }, { country: exact }] });
    }
    if (query.city) {
      const exact = new RegExp(`^${escapeRegex(query.city)}$`, 'i');
      conditions.push({ _id: { $in: await this.dayModel.distinct('itinerary', { city: exact }) } });
    }
    // ITN-21: duration filter on the number of days.
    if (query.minDays != null || query.maxDays != null) {
      const count: Record<string, number> = {};
      if (query.minDays != null) count.$gte = query.minDays;
      if (query.maxDays != null) count.$lte = query.maxDays;
      const matching = await this.dayModel.aggregate<{ _id: Types.ObjectId }>([
        { $group: { _id: '$itinerary', days: { $sum: 1 } } },
        { $match: { days: count } },
        { $project: { _id: 1 } },
      ]);
      conditions.push({ _id: { $in: matching.map((m) => m._id) } });
    }
    if (conditions.length) filter.$and = conditions;

    const page = await paginate(this.itineraryModel, filter, query.page, {
      sort: { createdAt: -1 },
      select: 'title countries country startDate owner clonedFrom createdAt',
      populate: { path: 'owner', select: 'name status' },
    });
    const dayCounts = await this.dayModel.aggregate<{ _id: Types.ObjectId; days: number }>([
      { $match: { itinerary: { $in: page.data.map((i: any) => i._id) } } },
      { $group: { _id: '$itinerary', days: { $sum: 1 } } },
    ]);
    const daysOf = new Map(dayCounts.map((c) => [String(c._id), c.days]));
    return {
      data: page.data.map((i: any) => ({
        _id: i._id,
        title: i.title,
        countries: countriesOf(i),
        dayCount: daysOf.get(String(i._id)) ?? 0,
        startDate: i.startDate,
        clonedFrom: i.clonedFrom,
        createdAt: i.createdAt,
        author: { _id: i.owner?._id, name: publicUserName(i.owner) },
      })),
      meta: page.meta,
    };
  }

  /** Public, not hidden, owner not deactivated. Everything else is a 404. */
  async getPublicOrFail(id: string) {
    const itinerary = await this.itineraryModel.findById(id).lean();
    if (!itinerary || !itinerary.isPublic || itinerary.isHidden) {
      throw new NotFoundException('Itinerary not found');
    }
    const owner = await this.userModel.findById(itinerary.owner).select('name status').lean();
    if (!owner || owner.status === AccountStatus.DEACTIVATED) {
      throw new NotFoundException('Itinerary not found');
    }
    return { itinerary, owner };
  }

  /** ITN-21: public view. No emails or private profile data. */
  async findPublic(id: string) {
    const { itinerary, owner } = await this.getPublicOrFail(id);
    const [days, activities] = await Promise.all([
      this.dayModel.find({ itinerary: itinerary._id }).sort({ order: 1 }).lean(),
      this.activityModel.find({ itinerary: itinerary._id }).sort({ order: 1 }).lean(),
    ]);
    const list = days.map((d) => ({
      _id: d._id,
      city: d.city,
      notes: d.notes ?? '',
      dayNumber: d.order,
      date: addDays(itinerary.startDate, d.order - 1),
      activities: activities
        .filter((a) => String(a.day) === String(d._id))
        .map((a) => ({
          _id: a._id,
          title: a.title,
          description: a.description,
          startTime: a.startTime,
          endTime: a.endTime,
          images: a.images ?? [],
          cost: a.cost,
          currency: a.currency,
        })),
    }));
    return {
      _id: itinerary._id,
      title: itinerary.title,
      countries: countriesOf(itinerary),
      startDate: itinerary.startDate,
      createdAt: (itinerary as any).createdAt,
      clonedFrom: itinerary.clonedFrom,
      author: { _id: owner._id, name: publicUserName(owner) },
      days: list,
      cityGroups: groupCities(list),
    };
  }

  /** ITN-21: deep copy into a PRIVATE itinerary owned by the cloner, with attribution. */
  async clone(id: string, userId: string) {
    const { itinerary, owner } = await this.getPublicOrFail(id);
    const copy = await this.itineraryModel.create({
      owner: new Types.ObjectId(userId),
      title: itinerary.title,
      // Copies the countries, also from a legacy single-country original (ITN-01)
      countries: countriesOf(itinerary),
      startDate: itinerary.startDate,
      isPublic: false,
      // Snapshot, so attribution survives deletion of the original
      clonedFrom: {
        itineraryId: itinerary._id,
        ownerId: itinerary.owner,
        ownerName: publicUserName(owner),
        title: itinerary.title,
      },
    });

    try {
      const [days, activities, budgets, transports] = await Promise.all([
        this.dayModel.find({ itinerary: itinerary._id }).sort({ order: 1 }).lean(),
        this.activityModel.find({ itinerary: itinerary._id }).sort({ order: 1 }).lean(),
        this.budgetModel.find({ itinerary: itinerary._id }).lean(),
        this.transportModel.find({ itinerary: itinerary._id }).lean(),
      ]);

      const dayIdMap = new Map<string, Types.ObjectId>();
      days.forEach((d) => dayIdMap.set(String(d._id), new Types.ObjectId()));

      await this.dayModel.insertMany(
        days.map((d) => ({
          _id: dayIdMap.get(String(d._id)),
          itinerary: copy._id,
          order: d.order,
          city: d.city,
          cityId: d.cityId,
          notes: d.notes,
        })),
      );
      await this.activityModel.insertMany(
        activities.map((a) => ({
          itinerary: copy._id,
          day: dayIdMap.get(String(a.day)),
          title: a.title,
          description: a.description,
          startTime: a.startTime,
          endTime: a.endTime,
          order: a.order,
          images: a.images ?? [],
          cost: a.cost,
          currency: a.currency,
        })),
      );
      await this.budgetModel.insertMany(
        budgets.map((b) => ({
          itinerary: copy._id,
          day: dayIdMap.get(String(b.day)),
          category: b.category,
          description: b.description,
          amount: b.amount,
          currency: b.currency,
        })),
      );
      await this.transportModel.insertMany(
        transports.map((t) => ({
          itinerary: copy._id,
          day: t.day ? dayIdMap.get(String(t.day)) : undefined,
          fromCity: t.fromCity,
          toCity: t.toCity,
          mode: t.mode,
          amount: t.amount,
          currency: t.currency,
        })),
      );
      return copy;
    } catch (error) {
      // No half-copied itinerary left behind
      await Promise.all([
        this.activityModel.deleteMany({ itinerary: copy._id }),
        this.budgetModel.deleteMany({ itinerary: copy._id }),
        this.transportModel.deleteMany({ itinerary: copy._id }),
        this.dayModel.deleteMany({ itinerary: copy._id }),
        this.itineraryModel.deleteOne({ _id: copy._id }),
      ]);
      throw error;
    }
  }
}