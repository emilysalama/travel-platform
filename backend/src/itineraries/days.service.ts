import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { CreateDayDto } from './dto/create-day.dto';
import { ReorderDaysDto } from './dto/reorder-days.dto';
import { UpdateDayDto } from './dto/update-day.dto';
import { DAYS_MAX } from './itinerary.constants';
import { ReferenceService } from '../reference/reference.service';
import { ItinerariesService } from './itineraries.service';
import { Activity } from './schemas/activity.schema';
import { BudgetEntry } from './schemas/budget-entry.schema';
import { ItineraryDay } from './schemas/itinerary-day.schema';
import { TransportCost } from './schemas/transport-cost.schema';
import { addDays, groupCities } from './utils/day-dates';

@Injectable()
export class DaysService {
  constructor(
    @InjectModel(ItineraryDay.name) private readonly dayModel: Model<ItineraryDay>,
    @InjectModel(Activity.name) private readonly activityModel: Model<Activity>,
    @InjectModel(BudgetEntry.name) private readonly budgetModel: Model<BudgetEntry>,
    @InjectModel(TransportCost.name) private readonly transportModel: Model<TransportCost>,
    private readonly itineraries: ItinerariesService,
    private readonly reference: ReferenceService,
  ) {}

  private view(day: { _id: any; city: string; order: number; notes?: string }, startDate: Date) {
    return {
      _id: day._id,
      city: day.city,
      notes: day.notes ?? '',
      dayNumber: day.order,
      date: addDays(startDate, day.order - 1),
    };
  }

  private async getDayOrFail(itineraryId: string, dayId: string, userId: string) {
    const itinerary = await this.itineraries.getOwnedOrFail(itineraryId, userId);
    const day = await this.dayModel.findOne({ _id: dayId, itinerary: itinerary._id });
    if (!day) throw new NotFoundException('Day not found');
    return { itinerary, day };
  }

  /** Days with derived dates and numbers, their activities, and consecutive city groups. */
  async list(itineraryId: string, userId: string) {
    const itinerary = await this.itineraries.getOwnedOrFail(itineraryId, userId);
    const [days, activities] = await Promise.all([
      this.dayModel.find({ itinerary: itinerary._id }).sort({ order: 1 }).lean(),
      this.activityModel.find({ itinerary: itinerary._id }).sort({ order: 1 }).lean(),
    ]);
    const list = days.map((d) => ({
      ...this.view(d, itinerary.startDate),
      activities: activities.filter((a) => String(a.day) === String(d._id)),
    }));
    return { itineraryId: itinerary._id, startDate: itinerary.startDate, days: list, cityGroups: groupCities(list) };
  }

  async add(itineraryId: string, userId: string, dto: CreateDayDto) {
    const itinerary = await this.itineraries.getOwnedOrFail(itineraryId, userId);
    const count = await this.dayModel.countDocuments({ itinerary: itinerary._id });
    if (count >= DAYS_MAX) throw new BadRequestException(`An itinerary can have at most ${DAYS_MAX} days`);
    const position = Math.min(dto.position ?? count + 1, count + 1);
    // Make room, then insert: numbering stays 1..n
    await this.dayModel.updateMany({ itinerary: itinerary._id, order: { $gte: position } }, { $inc: { order: 1 } });
    // ITN-05: the city comes from the official list shared with hotels and airports.
    const { name: city, cityId } = await this.reference.requireCity(dto.city);
    const notes = dto.notes?.trim();
    const day = await this.dayModel.create({
      itinerary: itinerary._id,
      order: position,
      city,
      cityId,
      ...(notes ? { notes } : {}),
    });
    const result = await this.view(day, itinerary.startDate);
    await this.itineraries.touch(itinerary._id);
    return result;
  }

  async update(itineraryId: string, dayId: string, userId: string, dto: UpdateDayDto) {
    const { itinerary, day } = await this.getDayOrFail(itineraryId, dayId, userId);
    if (dto.city === undefined && dto.notes === undefined) {
      throw new BadRequestException('Provide a city or notes to update');
    }
    if (dto.city !== undefined) {
      const official = await this.reference.requireCity(dto.city);
      day.city = official.name;
      day.cityId = official.cityId;
    }
    if (dto.notes !== undefined) {
      const notes = dto.notes.trim();
      day.notes = notes ? notes : undefined;
    }
    await day.save();
    const result = await this.view(day, itinerary.startDate);
    await this.itineraries.touch(itinerary._id);
    return result;
  }

  async remove(itineraryId: string, dayId: string, userId: string) {
    const { itinerary, day } = await this.getDayOrFail(itineraryId, dayId, userId);
    await this.activityModel.deleteMany({ day: day._id });
    await this.budgetModel.deleteMany({ day: day._id });
    await this.transportModel.deleteMany({ day: day._id });
    await day.deleteOne();
    await this.dayModel.updateMany({ itinerary: itinerary._id, order: { $gt: day.order } }, { $inc: { order: -1 } });
    await this.itineraries.touch(itinerary._id);
    return { deleted: true };
  }

  async reorder(itineraryId: string, userId: string, dto: ReorderDaysDto) {
    const itinerary = await this.itineraries.getOwnedOrFail(itineraryId, userId);
    const days = await this.dayModel.find({ itinerary: itinerary._id }).select('_id').lean();
    const existing = new Set(days.map((d) => String(d._id)));
    const exact = dto.dayIds.length === existing.size && dto.dayIds.every((id) => existing.has(id));
    if (!exact) throw new BadRequestException('dayIds must list every day of this itinerary exactly once');
    await this.dayModel.bulkWrite(
      dto.dayIds.map((id, i) => ({
        updateOne: { filter: { _id: id, itinerary: itinerary._id }, update: { $set: { order: i + 1 } } },
      })),
    );
    const result = await this.list(itineraryId, userId);
    await this.itineraries.touch(itinerary._id);
    return result;
  }
}