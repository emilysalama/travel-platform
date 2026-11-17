import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Patch, Res } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { Response } from 'express';
import type { AuthUser } from '../auth/auth-user.interface';
import { clearAuthCookies } from '../auth/auth.cookies';
import { CurrentUser } from '../auth/decorators';
import { DeactivateAccountDto } from './dto/deactivate-account.dto';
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

  // ACC-12
  @Delete('me')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary:
      'Deactivate my account after confirming my password (ACC-12). Blocked while I have upcoming Confirmed bookings',
  })
  @ApiNoContentResponse({ description: 'Account deactivated; all sessions ended' })
  @ApiBadRequestResponse({ description: 'Wrong password' })
  @ApiForbiddenResponse({ description: 'Only registered users can deactivate their own account' })
  @ApiConflictResponse({ description: 'Upcoming Confirmed bookings exist' })
  async deactivateMe(
    @CurrentUser() user: AuthUser,
    @Body() dto: DeactivateAccountDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.usersService.deactivateMe(user.id, dto);
    clearAuthCookies(res);
  }
}
