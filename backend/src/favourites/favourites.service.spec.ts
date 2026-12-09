import { BadRequestException, NotFoundException } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { Types } from 'mongoose';
import { Hotel } from '../hotels/schemas/hotel.schema';
import { Itinerary } from '../itineraries/schemas/itinerary.schema';
import { FavouritesService } from './favourites.service';
import { Favourite } from './schemas/favourite.schema';

describe('FavouritesService (BON-02)', () => {
  let service: FavouritesService;
  const userId = new Types.ObjectId().toHexString();
  const hotelId = new Types.ObjectId().toHexString();
  const itineraryId = new Types.ObjectId().toHexString();

  let favouriteModel: any;
  let hotelModel: any;
  let itineraryModel: any;

  beforeEach(async () => {
    favouriteModel = {
      find: jest.fn(),
      findOne: jest.fn(),
      create: jest.fn(),
      deleteOne: jest.fn(),
    };
    hotelModel = { findOne: jest.fn(), find: jest.fn() };
    itineraryModel = { findOne: jest.fn(), find: jest.fn() };

    const module = await Test.createTestingModule({
      providers: [
        FavouritesService,
        { provide: getModelToken(Favourite.name), useValue: favouriteModel },
        { provide: getModelToken(Hotel.name), useValue: hotelModel },
        { provide: getModelToken(Itinerary.name), useValue: itineraryModel },
      ],
    }).compile();

    service = module.get(FavouritesService);
  });

  it('saves an active hotel to favourites', async () => {
    hotelModel.findOne.mockReturnValue({
      select: () => ({ lean: () => Promise.resolve({ _id: new Types.ObjectId(hotelId) }) }),
    });
    favouriteModel.findOne.mockReturnValue({ lean: () => Promise.resolve(null) });
    favouriteModel.create.mockResolvedValue({});

    const res = await service.add(userId, { itemType: 'hotel', itemId: hotelId });
    expect(res).toEqual({ saved: true, itemType: 'hotel', itemId: hotelId });
    expect(favouriteModel.create).toHaveBeenCalledTimes(1);
  });

  it('throws NotFoundException when saving a private or missing itinerary', async () => {
    itineraryModel.findOne.mockReturnValue({
      select: () => ({ lean: () => Promise.resolve(null) }),
    });

    await expect(
      service.add(userId, { itemType: 'itinerary', itemId: itineraryId }),
    ).rejects.toThrow(NotFoundException);
  });

  it('removes a favourite cleanly', async () => {
    favouriteModel.deleteOne.mockResolvedValue({ deletedCount: 1 });
    const res = await service.remove(userId, 'hotel', hotelId);
    expect(res).toEqual({ saved: false, itemType: 'hotel', itemId: hotelId });
  });

  it('rejects invalid itemId on remove', async () => {
    await expect(service.remove(userId, 'hotel', 'not-an-id')).rejects.toThrow(
      BadRequestException,
    );
  });
});
