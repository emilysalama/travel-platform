import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { PAGE_SIZE } from '../common/constants';
import { CreateItineraryDto } from './dto/create-itinerary.dto';
import { UpdateItineraryDto } from './dto/update-itinerary.dto';
import { Itinerary, ItineraryDocument } from './schemas/itinerary.schema';

@Injectable()
export class ItinerariesService {
  constructor(@InjectModel(Itinerary.name) private readonly itineraryModel: Model<Itinerary>) {}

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

  async findMine(userId: string, page: number) {
    const filter = { owner: new Types.ObjectId(userId) };
    const [items, total] = await Promise.all([
      this.itineraryModel
        .find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * PAGE_SIZE)
        .limit(PAGE_SIZE)
        .lean(),
      this.itineraryModel.countDocuments(filter),
    ]);
    return { items, total, page, pageSize: PAGE_SIZE, totalPages: Math.ceil(total / PAGE_SIZE) };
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
    // TODO (days/activities/budgets steps): cascade-delete children here
    await itinerary.deleteOne();
    return { deleted: true };
  }
}
