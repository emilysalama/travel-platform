import { NotFoundException } from '@nestjs/common';
import { ActivitiesService } from './activities.service';

describe('ActivitiesService.removeImage (ITN-12)', () => {
  const userId = 'user-1';
  const activityId = '665f1c2a9b1e8a0012345678';
  const urlA = 'http://localhost:3000/api/uploads/images/a.png';
  const urlB = 'http://localhost:3000/api/uploads/images/b.jpg';

  let activity: any;
  let activityModel: any;
  let itineraries: any;
  let service: ActivitiesService;

  beforeEach(() => {
    activity = {
      _id: activityId,
      itinerary: 'itin-1',
      images: [urlA, urlB],
      save: jest.fn(async () => activity),
    };
    activityModel = { findById: jest.fn().mockResolvedValue(activity) };
    itineraries = {
      getOwnedOrFail: jest.fn().mockResolvedValue({ _id: 'itin-1' }),
      touch: jest.fn().mockResolvedValue(undefined),
    };
    service = new ActivitiesService(activityModel, {} as any, itineraries, {} as any);
  });

  it('removes the image by filename and returns the updated activity', async () => {
    const result = await service.removeImage(activityId, userId, 'a.png');

    expect(itineraries.getOwnedOrFail).toHaveBeenCalledWith('itin-1', userId);
    expect(result.images).toEqual([urlB]);
    expect(activity.save).toHaveBeenCalled();
  });

  it('returns 404 if the image is not attached to the activity', async () => {
    await expect(
      service.removeImage(activityId, userId, 'missing.png'),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(activity.save).not.toHaveBeenCalled();
  });

  it('returns 404 if the activity belongs to another user', async () => {
    itineraries.getOwnedOrFail.mockRejectedValue(new NotFoundException());

    await expect(
      service.removeImage(activityId, 'other-user', 'a.png'),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(activity.save).not.toHaveBeenCalled();
  });

  it('returns 404 if the activity does not exist', async () => {
    activityModel.findById.mockResolvedValue(null);

    await expect(
      service.removeImage(activityId, userId, 'a.png'),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});