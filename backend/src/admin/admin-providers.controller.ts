
import {
  Body,
  Controller,
  Param,
  Patch,
  Post,
} from '@nestjs/common';

import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';

import { CurrentUser, Roles } from '../auth/decorators';
import type { AuthUser } from '../auth/auth-user.interface';
import { Role } from '../common/enums';

import {
  AdminProvidersService,
} from './admin-providers.service';

import {
  CreateProviderModeratorDto,
} from './dto/create-provider-moderator.dto';

@ApiTags('Admin - Providers')
@ApiCookieAuth()
@Roles(Role.ADMIN)
@Controller('admin')
export class AdminProvidersController {
  constructor(
    private readonly providers: AdminProvidersService,
  ) {}

  // ==========================================
  // ACC-13 — CREATE PROVIDER MODERATOR
  // ==========================================

  @Post('moderators')
  @ApiOperation({
    summary:
      'Create a hotel or airline moderator assigned to one provider (ACC-13)',
  })
  @ApiCreatedResponse({
    description:
      'Moderator created successfully. Temporary password returned once.',
  })
  @ApiBadRequestResponse({
    description:
      'Invalid moderator details or provider ID',
  })
  @ApiConflictResponse({
    description:
      'Email already registered or hotel inactive',
  })
  @ApiNotFoundResponse({
    description:
      'Assigned hotel or airline not found',
  })
  @ApiForbiddenResponse({
    description: 'Admins only',
  })
  createModerator(
    @Body() dto: CreateProviderModeratorDto,
  ) {
    return this.providers.createModerator(dto);
  }

  // ==========================================
  // ACC-15 — DEACTIVATE HOTEL PROVIDER
  // ==========================================

  @Patch('providers/hotel/:id/deactivate')
  @ApiOperation({
    summary:
      'Deactivate a hotel provider (ACC-15)',
    description:
      'Stops the hotel from accepting new reservations. Existing reservations are preserved.',
  })
  @ApiParam({
    name: 'id',
    description: 'MongoDB ID of the hotel',
  })
  @ApiOkResponse({
    description:
      'Hotel deactivated successfully',
  })
  @ApiBadRequestResponse({
    description: 'Invalid hotel ID',
  })
  @ApiNotFoundResponse({
    description: 'Hotel not found',
  })
  @ApiConflictResponse({
    description: 'Hotel is already deactivated',
  })
  @ApiForbiddenResponse({
    description: 'Admins only',
  })
  deactivateHotel(
    @Param('id') hotelId: string,
    @CurrentUser() admin: AuthUser,
  ) {
    return this.providers.deactivateHotel(hotelId, admin.id);
  }

  // ==========================================
  // ACC-15 — REACTIVATE HOTEL PROVIDER
  // ==========================================

  @Patch('providers/hotel/:id/reactivate')
  @ApiOperation({
    summary:
      'Reactivate a hotel provider (ACC-15)',
    description:
      'Allows an active hotel to become bookable again, subject to room availability.',
  })
  @ApiParam({
    name: 'id',
    description: 'MongoDB ID of the hotel',
  })
  @ApiOkResponse({
    description:
      'Hotel reactivated successfully',
  })
  @ApiBadRequestResponse({
    description: 'Invalid hotel ID',
  })
  @ApiNotFoundResponse({
    description: 'Hotel not found',
  })
  @ApiConflictResponse({
    description: 'Hotel is already active',
  })
  @ApiForbiddenResponse({
    description: 'Admins only',
  })
  reactivateHotel(
    @Param('id') hotelId: string,
    @CurrentUser() admin: AuthUser,
  ) {
    return this.providers.reactivateHotel(hotelId, admin.id);
  }
}
