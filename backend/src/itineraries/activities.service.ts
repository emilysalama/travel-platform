import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { UploadsService, assertCanAttachImages } from '../uploads/uploads.service';
import { ImageUploadContext } from '../uploads/uploads.constants';
import { ReferenceService } from '../reference/reference.service';
import { AttachActivityImagesDto } from './dto/attach-activity-images.dto';
import { CreateActivityDto } from './dto/create-activity.dto';
import { UpdateActivityDto } from './dto/update-activity.dto';
import { ItinerariesService } from './itineraries.service';
import { Activity } from './schemas/activity.schema';
import { ItineraryDay } from './schemas/itinerary-day.schema';

@Injectable()
export class ActivitiesService {
  constructor(
    @InjectModel(Activity.name)
    private readonly activityModel: Model<Activity>,
    @InjectModel(ItineraryDay.name)
    private readonly dayModel: Model<ItineraryDay>,
    private readonly itineraries: ItinerariesService,
    private readonly uploadsService: UploadsService,
    private readonly reference: ReferenceService,
  ) {}

  private checkTimes(start?: string, end?: string) {
    if (start && end && start >= end) {
      throw new BadRequestException('endTime must be after startTime');
    }
  }

  /**
   * ITN-10: the effective cost after a create/update. A cost needs a supported
   * currency; null clears both. Returns the fields to store.
   */
  private async resolveCost(
    dto: { cost?: number | null; currency?: string },
    current?: { cost?: number; currency?: string },
  ): Promise<{ cost?: number; currency?: string }> {
    if (dto.cost === null) return { cost: undefined, currency: undefined };
    const cost = dto.cost ?? current?.cost;
    if (cost === undefined) {
      if (dto.currency !== undefined) {
        throw new BadRequestException('Set a cost to give it a currency');
      }
      return {};
    }
    const currency = (dto.currency ?? current?.currency)?.toUpperCase();
    if (!currency) {
      throw new BadRequestException('currency is required when cost is set');
    }
    const supported = await this.reference.getCurrencies();
    if (!supported.includes(currency)) {
      throw new BadRequestException(`Unsupported currency code: ${currency}`);
    }
    return { cost, currency };
  }

  async create(
    itineraryId: string,
    dayId: string,
    userId: string,
    dto: CreateActivityDto,
  ) {
    const itinerary = await this.itineraries.getOwnedOrFail(
      itineraryId,
      userId,
    );

    const day = await this.dayModel.findOne({
      _id: dayId,
      itinerary: itinerary._id,
    });

    if (!day) {
      throw new NotFoundException('Day not found');
    }

    this.checkTimes(dto.startTime, dto.endTime);
    const { cost, currency } = await this.resolveCost(dto);
    const { cost: _cost, currency: _currency, ...fields } = dto;

    const count = await this.activityModel.countDocuments({
      day: day._id,
    });

    const result = await this.activityModel.create({
      ...fields,
      ...(cost !== undefined ? { cost, currency } : {}),
      itinerary: itinerary._id,
      day: day._id,
      order: count + 1,
    });
    await this.itineraries.touch(itinerary._id);
    return result;
  }

  /** Ownership goes through the parent itinerary. 404 if missing or not yours. */
  private async getOwnedActivity(activityId: string, userId: string) {
    const activity = await this.activityModel.findById(activityId);

    if (!activity) {
      throw new NotFoundException('Activity not found');
    }

    await this.itineraries.getOwnedOrFail(
      String(activity.itinerary),
      userId,
    );

    return activity;
  }

  async update(
    activityId: string,
    userId: string,
    dto: UpdateActivityDto,
  ) {
    const activity = await this.getOwnedActivity(activityId, userId);

    this.checkTimes(
      dto.startTime ?? activity.startTime,
      dto.endTime ?? activity.endTime,
    );

    const priced = await this.resolveCost(dto, activity);
    const { cost: _cost, currency: _currency, ...fields } = dto;

    Object.assign(activity, fields);
    if (dto.cost !== undefined || dto.currency !== undefined) {
      activity.cost = priced.cost;
      activity.currency = priced.currency;
    }

    const result = await activity.save();
    await this.itineraries.touch(activity.itinerary);
    return result;
  }

  async attachImages(
    activityId: string,
    userId: string,
    dto: AttachActivityImagesDto,
  ) {
    // Check ownership before attaching any image.
    const activity = await this.getOwnedActivity(activityId, userId);

    const currentImages = activity.images ?? [];

    // Enforce the shared upload service's activity image limit.
    assertCanAttachImages(
      ImageUploadContext.ACTIVITY,
      currentImages.length,
      dto.imageUrls.length,
    );

    // Do not allow the same image to be attached more than once.
    const existingImages = new Set(currentImages);

    for (const imageUrl of dto.imageUrls) {
      if (existingImages.has(imageUrl)) {
        throw new BadRequestException(
          'This image is already attached to the activity',
        );
      }

      const filename = imageUrl.split('/').pop();

      if (!filename) {
        throw new BadRequestException('Invalid activity image URL');
      }

      // Confirm that the uploaded image actually exists.
      await this.uploadsService.getImage(filename);
    }

    activity.images = [...currentImages, ...dto.imageUrls];

    const result = await activity.save();
    await this.itineraries.touch(activity.itinerary);
    return result;
  }

  async removeImage(activityId: string, userId: string, imageId: string) {
    // Same ownership check as attach: 404 if the activity is missing or not yours.
    const activity = await this.getOwnedActivity(activityId, userId);

    const currentImages = activity.images ?? [];

    // imageId is the filename, i.e. the last segment of the stored URL.
    const remaining = currentImages.filter(
      (url) => url.split('/').pop() !== imageId,
    );

    if (remaining.length === currentImages.length) {
      throw new NotFoundException('Image is not attached to this activity');
    }

    activity.images = remaining;

    const result = await activity.save();
    await this.itineraries.touch(activity.itinerary);
    return result;
  }

  async remove(activityId: string, userId: string) {
    const activity = await this.getOwnedActivity(activityId, userId);

    await activity.deleteOne();

    await this.activityModel.updateMany(
      {
        day: activity.day,
        order: { $gt: activity.order },
      },
      {
        $inc: { order: -1 },
      },
    );

    await this.itineraries.touch(activity.itinerary);
    return { deleted: true };
  }
}