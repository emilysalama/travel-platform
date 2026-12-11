
import {
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals';

import { BadRequestException, NotFoundException } from '@nestjs/common';
import type { Model } from 'mongoose';

import { ReferenceService } from '../reference/reference.service';
import { UploadsService } from '../uploads/uploads.service';
import { ActivitiesService } from './activities.service';
import { AttachActivityImagesDto } from './dto/attach-activity-images.dto';
import { ItinerariesService } from './itineraries.service';
import { Activity } from './schemas/activity.schema';
import { ItineraryDay } from './schemas/itinerary-day.schema';

type JestMock = ReturnType<typeof jest.fn>;

describe('ActivitiesService - ITN-12 activity images', () => {
  const activityId = '507f1f77bcf86cd799439011';
  const userId = '507f1f77bcf86cd799439012';

  const imageUrl =
    '/api/uploads/images/123e4567-e89b-42d3-a456-426614174000.jpg';

  let service: ActivitiesService;

  let activityModel: {
    findById: JestMock;
  };

  let itineraries: {
    getOwnedOrFail: JestMock;
    touch: JestMock;
  };

  let uploadsService: {
    getImage: JestMock;
  };

  let activity: {
    itinerary: string;
    images: string[];
    save: JestMock;
  };

  const dto: AttachActivityImagesDto = {
    imageUrls: [imageUrl],
  };

  beforeEach(() => {
    activity = {
      itinerary: activityId,
      images: [],
      save: jest.fn().mockImplementation(async () => activity),
    };

    activityModel = {
      findById: jest.fn().mockImplementation(async () => activity),
    };

    itineraries = {
      getOwnedOrFail: jest.fn().mockImplementation(async () => ({})),
      touch: jest.fn().mockImplementation(async () => undefined),
    };

    uploadsService = {
      getImage: jest.fn().mockImplementation(() => ({
        path: '/uploads/test.jpg',
        mimeType: 'image/jpeg',
      })),
    };

    service = new ActivitiesService(
      activityModel as unknown as Model<Activity>,
      {} as Model<ItineraryDay>,
      itineraries as unknown as ItinerariesService,
      uploadsService as unknown as UploadsService,
      {} as ReferenceService,
    );
  });

  it('attaches an uploaded image to an owned activity', async () => {
    const result = await service.attachImages(
      activityId,
      userId,
      dto,
    );

    expect(activityModel.findById).toHaveBeenCalledWith(activityId);

    expect(itineraries.getOwnedOrFail).toHaveBeenCalledWith(
      activityId,
      userId,
    );

    expect(uploadsService.getImage).toHaveBeenCalledWith(
      '123e4567-e89b-42d3-a456-426614174000.jpg',
    );

    expect(activity.images).toEqual([imageUrl]);
    expect(activity.save).toHaveBeenCalled();
    expect(result.images).toEqual([imageUrl]);
  });

  it('rejects when the activity does not exist', async () => {
    activityModel.findById.mockImplementation(async () => null);

    await expect(
      service.attachImages(activityId, userId, dto),
    ).rejects.toBeInstanceOf(NotFoundException);

    expect(itineraries.getOwnedOrFail).not.toHaveBeenCalled();
    expect(uploadsService.getImage).not.toHaveBeenCalled();
  });

  it('rejects when the user does not own the itinerary', async () => {
    itineraries.getOwnedOrFail.mockImplementation(async () => {
      throw new NotFoundException('Itinerary not found');
    });

    await expect(
      service.attachImages(activityId, userId, dto),
    ).rejects.toBeInstanceOf(NotFoundException);

    expect(uploadsService.getImage).not.toHaveBeenCalled();
    expect(activity.save).not.toHaveBeenCalled();
  });

  it('rejects an image that does not exist in uploads storage', async () => {
    uploadsService.getImage.mockImplementation(() => {
      throw new NotFoundException('Image not found');
    });

    await expect(
      service.attachImages(activityId, userId, dto),
    ).rejects.toBeInstanceOf(NotFoundException);

    expect(activity.save).not.toHaveBeenCalled();
  });

  it('rejects duplicate images', async () => {
    activity.images = [imageUrl];

    await expect(
      service.attachImages(activityId, userId, dto),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(activity.save).not.toHaveBeenCalled();
  });

  it('rejects more than five images per activity', async () => {
    activity.images = [
      'image1.jpg',
      'image2.jpg',
      'image3.jpg',
      'image4.jpg',
      'image5.jpg',
    ];

    await expect(
      service.attachImages(activityId, userId, dto),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(uploadsService.getImage).not.toHaveBeenCalled();
    expect(activity.save).not.toHaveBeenCalled();
  });
});
