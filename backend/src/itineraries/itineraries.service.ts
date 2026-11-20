import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { paginate } from '../common/utils/paginate';
import { CreateItineraryDto } from './dto/create-itinerary.dto';
import { UpdateItineraryDto } from './dto/update-itinerary.dto';
import { Activity } from './schemas/activity.schema';
import { BudgetEntry } from './schemas/budget-entry.schema';
import { ItineraryDay } from './schemas/itinerary-day.schema';
import { Itinerary, ItineraryDocument } from './schemas/itinerary.schema';
import { TransportCost } from './schemas/transport-cost.schema';

@Injectable()
export class ItinerariesService {
  constructor(
    @InjectModel(Itinerary.name) private readonly itineraryModel: Model<Itinerary>,
    @InjectModel(ItineraryDay.name) private readonly dayModel: Model<ItineraryDay>,
    @InjectModel(Activity.name) private readonly activityModel: Model<Activity>,
    @InjectModel(BudgetEntry.name) private readonly budgetModel: Model<BudgetEntry>,
    @InjectModel(TransportCost.name) private readonly transportModel: Model<TransportCost>,
  ) {}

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

  create(userId: string, dto: CreateItineraryDto) {
    return this.itineraryModel.create({
      ...dto,
      startDate: new Date(dto.startDate),
      owner: new Types.ObjectId(userId),
    });
  }

  findMine(userId: string, page: number) {
    return paginate(this.itineraryModel, { owner: new Types.ObjectId(userId) }, page, {
      sort: { createdAt: -1 },
    });
  }

  async findOne(id: string, userId: string, isAdmin = false) {
    const itinerary = await this.itineraryModel.findById(id);
    if (!itinerary) throw new NotFoundException('Itinerary not found');
    if (itinerary.owner.equals(userId) || (isAdmin && (itinerary.isPublic || itinerary.isHidden))) return itinerary;
    throw new NotFoundException('Itinerary not found');
  }

  async update(id: string, userId: string, dto: UpdateItineraryDto) {
    const itinerary = await this.getOwnedOrFail(id, userId);
    const { startDate, ...rest } = dto;
    Object.assign(itinerary, rest);
    if (startDate) itinerary.startDate = new Date(startDate);
    return itinerary.save();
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