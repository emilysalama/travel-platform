import { Body, Controller, Get, Patch } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiCookieAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { AuthUser } from '../auth/auth-user.interface';
import { CurrentUser } from '../auth/decorators';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { UsersService } from './users.service';

@ApiTags('Users')
@ApiCookieAuth()
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  // Profile of the logged-in user (the ownership rules of ACC-11 are enforced by the guards/helpers)
  @Get('me')
  @ApiOperation({ summary: 'Get my profile' })
  @ApiOkResponse({ description: 'Profile of the logged-in user' })
  @ApiUnauthorizedResponse({ description: 'Not logged in' })
  getMe(@CurrentUser() user: AuthUser) {
    return this.usersService.getMe(user.id);
  }

  // ACC-09
  @Patch('me')
  @ApiOperation({ summary: 'Edit my name, phone and preferred currency (ACC-09)' })
  @ApiOkResponse({ description: 'Updated profile' })
  @ApiBadRequestResponse({ description: 'Invalid name, phone or currency, or nothing to update' })
  @ApiUnauthorizedResponse({ description: 'Not logged in' })
  updateMe(@CurrentUser() user: AuthUser, @Body() dto: UpdateProfileDto) {
    return this.usersService.updateMe(user.id, dto);
  }
}
