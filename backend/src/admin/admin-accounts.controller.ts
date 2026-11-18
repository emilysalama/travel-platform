import { Body, Controller, Get, HttpCode, HttpStatus, Param, Patch, Post, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Role } from '../common/enums';
import { CurrentUser, Roles } from '../auth/decorators';
import type { AuthUser } from '../auth/auth-user.interface';
import { AdminAccountsService } from './admin-accounts.service';
import { ListAccountsQueryDto } from './dto/list-accounts-query.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';

@ApiTags('Admin')
@ApiCookieAuth()
@Roles(Role.ADMIN)
@Controller('admin')
export class AdminAccountsController {
  constructor(private readonly accounts: AdminAccountsService) {}

  // ACC-14
  @Get('accounts')
  @ApiOperation({ summary: 'List all accounts with search, role/status filters and pagination (ACC-14)' })
  @ApiOkResponse({ description: 'Page of accounts (name, email, role, status, registration date)' })
  @ApiForbiddenResponse({ description: 'Admins only' })
  list(@Query() query: ListAccountsQueryDto) {
    return this.accounts.listAccounts(query);
  }

  // ACC-15, ACC-16
  @Patch('accounts/:id/suspend')
  @ApiOperation({ summary: 'Suspend a user or moderator account; revokes their sessions (ACC-15, ACC-16)' })
  @ApiOkResponse({ description: 'Account suspended' })
  @ApiNotFoundResponse({ description: 'Account not found' })
  @ApiForbiddenResponse({ description: 'Admins only; admin accounts cannot be suspended' })
  @ApiConflictResponse({ description: 'Already suspended, or account is deactivated' })
  suspend(@Param('id') id: string, @CurrentUser() admin: AuthUser) {
    return this.accounts.suspend(id, admin.id);
  }

  // ACC-15, ACC-16
  @Patch('accounts/:id/reactivate')
  @ApiOperation({ summary: 'Reactivate a suspended user or moderator account (ACC-15, ACC-16)' })
  @ApiOkResponse({ description: 'Account reactivated' })
  @ApiNotFoundResponse({ description: 'Account not found' })
  @ApiForbiddenResponse({ description: 'Admins only' })
  @ApiConflictResponse({ description: 'Not suspended, or account is deactivated' })
  reactivate(@Param('id') id: string, @CurrentUser() admin: AuthUser) {
    return this.accounts.reactivate(id, admin.id);
  }

  // ACC-07a
  @Post('users/:id/reset-password')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Reset a user or moderator to a temporary password (ACC-07a). They must set a new one at next login',
  })
  @ApiOkResponse({ description: 'Password reset; a generated temporary password is returned once' })
  @ApiBadRequestResponse({ description: 'Temporary password does not meet the password rules' })
  @ApiNotFoundResponse({ description: 'Account not found' })
  @ApiForbiddenResponse({ description: 'Admins only; admin passwords cannot be reset here' })
  @ApiConflictResponse({ description: 'Account is deactivated' })
  resetPassword(
    @Param('id') id: string,
    @Body() dto: ResetPasswordDto,
    @CurrentUser() admin: AuthUser,
  ) {
    return this.accounts.resetPassword(id, dto, admin.id);
  }
}
