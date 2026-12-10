import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Hotel } from '../hotels/schemas/hotel.schema';
import { Itinerary } from '../itineraries/schemas/itinerary.schema';
import { CreateFavouriteDto } from './dto/create-favourite.dto';
import { Favourite, type FavouriteItemType } from './schemas/favourite.schema';

@Injectable()
export class FavouritesService {
  constructor(
    @InjectModel(Favourite.name)
    private readonly favouriteModel: Model<Favourite>,
    @InjectModel(Hotel.name)
    private readonly hotelModel: Model<Hotel>,
    @InjectModel(Itinerary.name)
    private readonly itineraryModel: Model<Itinerary>,
  ) {}

  async list(userId: string) {
    const favs = await this.favouriteModel
      .find({ user: new Types.ObjectId(userId) })
      .sort({ createdAt: -1 })
      .lean();

    const hotelIds = favs
      .filter((f) => f.itemType === 'hotel')
      .map((f) => f.itemId);
    const itineraryIds = favs
      .filter((f) => f.itemType === 'itinerary')
      .map((f) => f.itemId);

    const [hotels, itineraries] = await Promise.all([
      hotelIds.length > 0
        ? this.hotelModel
            .find({ _id: { $in: hotelIds }, isActive: { $ne: false } })
            .select('name city country starClass photos averageRating ratingCount')
            .lean()
        : Promise.resolve([]),
      itineraryIds.length > 0
        ? this.itineraryModel
            .find({
              _id: { $in: itineraryIds },
              isPublic: true,
              isHidden: { $ne: true },
            })
            .select('title countries country startDate')
            .lean()
        : Promise.resolve([]),
    ]);

    return {
      hotels: hotels.map((h: any) => ({
        id: String(h._id),
        name: h.name,
        city: h.city,
        country: h.country,
        starClass: h.starClass,
        photo: Array.isArray(h.photos) ? h.photos[0] : undefined,
        averageRating: h.averageRating ?? null,
        ratingCount: h.ratingCount ?? 0,
      })),
      itineraries: itineraries.map((it: any) => ({
        id: String(it._id),
        title: it.title,
        countries:
          Array.isArray(it.countries) && it.countries.length > 0
            ? it.countries
            : it.country
              ? [it.country]
              : [],
        startDate: it.startDate,
      })),
      items: favs.map((f) => ({
        itemType: f.itemType,
        itemId: String(f.itemId),
      })),
    };
  }

  async add(userId: string, dto: CreateFavouriteDto) {
    const targetId = new Types.ObjectId(dto.itemId);

    if (dto.itemType === 'hotel') {
      const hotel = await this.hotelModel
        .findOne({ _id: targetId, isActive: { $ne: false } })
        .select('_id')
        .lean();
      if (!hotel) throw new NotFoundException('Hotel not found');
    } else {
      const itinerary = await this.itineraryModel
        .findOne({ _id: targetId, isPublic: true, isHidden: { $ne: true } })
        .select('_id')
        .lean();
      if (!itinerary) throw new NotFoundException('Public itinerary not found');
    }

    const existing = await this.favouriteModel
      .findOne({
        user: new Types.ObjectId(userId),
        itemType: dto.itemType,
        itemId: targetId,
      })
      .lean();
    if (existing) {
      return {
        saved: true,
        itemType: dto.itemType,
        itemId: dto.itemId,
      };
    }

    await this.favouriteModel.create({
      user: new Types.ObjectId(userId),
      itemType: dto.itemType,
      itemId: targetId,
    });

    return {
      saved: true,
      itemType: dto.itemType,
      itemId: dto.itemId,
    };
  }

  async remove(userId: string, itemType: FavouriteItemType, itemId: string) {
    if (itemType !== 'hotel' && itemType !== 'itinerary') {
      throw new BadRequestException('Invalid itemType');
    }
    if (!Types.ObjectId.isValid(itemId)) {
      throw new BadRequestException('Invalid itemId');
    }
    await this.favouriteModel.deleteOne({
      user: new Types.ObjectId(userId),
      itemType,
      itemId: new Types.ObjectId(itemId),
    });
    return { saved: false, itemType, itemId };
  }
}
