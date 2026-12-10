import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { UploadsService, assertCanAttachImages } from '../uploads/uploads.service';
import { ImageUploadContext } from '../uploads/uploads.constants';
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
  ) {}

  private checkTimes(start?: string, end?: string) {
    if (start && end && start >= end) {
      throw new BadRequestException('endTime must be after startTime');
    }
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

    const count = await this.activityModel.countDocuments({
      day: day._id,
    });

    return this.activityModel.create({
      ...dto,
      itinerary: itinerary._id,
      day: day._id,
      order: count + 1,
    });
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

    Object.assign(activity, dto);

    return activity.save();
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

    return activity.save();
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

    return activity.save();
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

    return { deleted: true };
  }
}