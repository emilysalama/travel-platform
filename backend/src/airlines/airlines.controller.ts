import { Body, Controller, Patch, Post } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { ACCESS_COOKIE } from '../common/constants';
import { Role } from '../common/enums';
import { CurrentUser, Roles } from '../auth/decorators';
import type { AuthUser } from '../auth/auth-user.interface';
import { CreateAirlineDto } from './dto/create-airline.dto';
import { UpdateAirlineDto } from './dto/update-airline.dto';
import { AirlinesService } from './airlines.service';

@ApiTags('Airlines')
@ApiCookieAuth(ACCESS_COOKIE)
@Controller('airlines')
export class AirlinesController {
  constructor(private readonly airlinesService: AirlinesService) {}

  @Post()
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: 'Create an airline profile (FLT-01)' })
  @ApiCreatedResponse({ description: 'Airline profile created' })
  @ApiBadRequestResponse({ description: 'Invalid airline profile fields' })
  @ApiConflictResponse({ description: 'Airline code is already in use' })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({ description: 'Only an admin can create an airline' })
  create(@Body() dto: CreateAirlineDto) {
    return this.airlinesService.create(dto);
  }

  @Patch('me')
  @Roles(Role.AIRLINE_MODERATOR)
  @ApiOperation({ summary: 'Edit the signed-in moderator’s airline profile (FLT-01)' })
  @ApiOkResponse({ description: 'Airline profile updated' })
  @ApiBadRequestResponse({ description: 'No fields supplied or invalid fields' })
  @ApiConflictResponse({ description: 'Airline code is already in use' })
  @ApiNotFoundResponse({ description: 'Assigned airline not found' })
  @ApiUnauthorizedResponse({ description: 'Authentication required' })
  @ApiForbiddenResponse({ description: 'Only an airline moderator can edit a profile' })
  updateMyAirline(
    @CurrentUser() user: AuthUser,
    @Body() dto: UpdateAirlineDto,
  ) {
    return this.airlinesService.updateMyAirline(user, dto);
  }
}
