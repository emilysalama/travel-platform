import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsMongoId, IsNotEmpty } from 'class-validator';
import type { FavouriteItemType } from '../schemas/favourite.schema';

export class CreateFavouriteDto {
  @ApiProperty({ enum: ['hotel', 'itinerary'], example: 'hotel' })
  @IsIn(['hotel', 'itinerary'])
  itemType: FavouriteItemType;

  @ApiProperty({ description: 'Hotel or public Itinerary ObjectId' })
  @IsNotEmpty()
  @IsMongoId()
  itemId: string;
}
