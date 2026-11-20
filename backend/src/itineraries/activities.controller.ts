import {
  Body,
  Controller,
  Delete,
  HttpCode,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../auth/auth-user.interface';
import { CurrentUser } from '../auth/decorators';
import { ActivitiesService } from './activities.service';
import { AttachActivityImagesDto } from './dto/attach-activity-images.dto';
import { CreateActivityDto } from './dto/create-activity.dto';
import { UpdateActivityDto } from './dto/update-activity.dto';
import { ParseObjectIdPipe } from './pipes/parse-object-id.pipe';

@ApiTags('Itinerary activities')
@Controller()
export class ActivitiesController {
  constructor(private readonly service: ActivitiesService) {}

  @Post('itineraries/:id/days/:dayId/activities')
  @ApiOperation({ summary: 'Add an activity to a day (ITN-10)' })
  create(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseObjectIdPipe) id: string,
    @Param('dayId', ParseObjectIdPipe) dayId: string,
    @Body() dto: CreateActivityDto,
  ) {
    return this.service.create(id, dayId, user.id, dto);
  }

  @Patch('activities/:id')
  @ApiOperation({ summary: 'Update an activity (ITN-10)' })
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: UpdateActivityDto,
  ) {
    return this.service.update(id, user.id, dto);
  }

  @Post('activities/:id/images')
  @ApiOperation({
    summary: 'Attach uploaded images to an activity (ITN-12)',
    description:
      'Accepts image URLs returned by POST /api/uploads/images with context=activity. ' +
      'The activity must belong to the authenticated user. Maximum five images per activity.',
  })
  attachImages(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: AttachActivityImagesDto,
  ) {
    return this.service.attachImages(id, user.id, dto);
  }

  @Delete('activities/:id/images/:imageId')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Remove an image from an activity (ITN-12)',
    description:
      'imageId is the filename (last segment) of the stored image URL. ' +
      'The activity must belong to the authenticated user. Returns the updated activity, or 404 if the image is not attached.',
  })
  removeImage(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseObjectIdPipe) id: string,
    @Param('imageId') imageId: string,
  ) {
    return this.service.removeImage(id, user.id, imageId);
  }

  @Delete('activities/:id')
  @HttpCode(200)
  @ApiOperation({ summary: 'Delete an activity (ITN-10)' })
  remove(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseObjectIdPipe) id: string,
  ) {
    return this.service.remove(id, user.id);
  }
}