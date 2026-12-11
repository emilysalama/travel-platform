import { Body, Controller, Delete, Get, Param, Post } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../auth/auth-user.interface';
import { CurrentUser, Roles } from '../auth/decorators';
import { ACCESS_COOKIE } from '../common/constants';
import { Role } from '../common/enums';
import { CreateFavouriteDto } from './dto/create-favourite.dto';
import { FavouritesService } from './favourites.service';
import type { FavouriteItemType } from './schemas/favourite.schema';

@ApiTags('Favourites')
@ApiCookieAuth(ACCESS_COOKIE)
@Roles(Role.USER)
@Controller('favourites')
export class FavouritesController {
  constructor(private readonly service: FavouritesService) {}

  @Get()
  @ApiOperation({ summary: 'List user favourite hotels and public itineraries (BON-02)' })
  list(@CurrentUser() user: AuthUser) {
    return this.service.list(user.id);
  }

  @Post()
  @ApiOperation({ summary: 'Save a hotel or public itinerary to favourites (BON-02)' })
  add(@CurrentUser() user: AuthUser, @Body() dto: CreateFavouriteDto) {
    return this.service.add(user.id, dto);
  }

  @Delete(':itemType/:itemId')
  @ApiOperation({ summary: 'Remove a hotel or public itinerary from favourites (BON-02)' })
  remove(
    @CurrentUser() user: AuthUser,
    @Param('itemType') itemType: FavouriteItemType,
    @Param('itemId') itemId: string,
  ) {
    return this.service.remove(user.id, itemType, itemId);
  }
}
