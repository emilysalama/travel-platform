import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Patch,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { clearAuthCookies, setAuthCookies } from './auth.cookies';
import { AuthService } from './auth.service';
import type { AuthUser } from './auth-user.interface';
import { REFRESH_COOKIE } from '../common/constants';
import { AllowPasswordChange, CurrentUser, Public } from './decorators';
import { ChangePasswordDto } from './dto/change-password.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  // ACC-01
  @Public()
  @Post('register')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Register a new user account (ACC-01)' })
  @ApiCreatedResponse({ description: 'Account created' })
  @ApiBadRequestResponse({ description: 'Invalid name, email, password or missing consent' })
  @ApiConflictResponse({ description: 'Email already registered' })
  register(@Body() dto: RegisterDto) {
    return this.authService.register(dto);
  }

  // ACC-04, ACC-05, ACC-19
  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Log in (ACC-04). Sets httpOnly access_token and refresh_token cookies',
  })
  @ApiOkResponse({ description: 'Logged in; user profile returned, tokens set as cookies' })
  @ApiUnauthorizedResponse({ description: 'Invalid email or password' })
  @ApiForbiddenResponse({ description: 'Account suspended' })
  @ApiTooManyRequestsResponse({ description: 'Locked for 15 minutes after 5 failed attempts' })
  async login(@Body() dto: LoginDto, @Res({ passthrough: true }) res: Response) {
    const { user, accessToken, refreshToken } = await this.authService.login(dto);
    setAuthCookies(res, accessToken, refreshToken);
    return { user };
  }

  // ACC-19. Public because the access cookie has usually expired by the time this is called;
  // the refresh cookie (sent only to /api/auth/*) is what proves the session.
  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Renew the session using the refresh_token cookie (sliding 30-minute window)',
  })
  @ApiOkResponse({ description: 'New access_token cookie set; refresh window extended' })
  @ApiUnauthorizedResponse({ description: 'Missing, unknown or expired refresh token' })
  @ApiForbiddenResponse({ description: 'Account suspended' })
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    try {
      const { user, accessToken, refreshToken } = await this.authService.refresh(
        req.cookies?.[REFRESH_COOKIE],
      );
      setAuthCookies(res, accessToken, refreshToken);
      return { user };
    } catch (err) {
      clearAuthCookies(res); // a dead session should not keep sending dead cookies
      throw err;
    }
  }

  // ACC-06. Public so it also works when the access cookie has expired.
  @Public()
  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Log out: revoke this session and clear the cookies (ACC-06)' })
  @ApiNoContentResponse({ description: 'Logged out (also when there was no session)' })
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    await this.authService.logout(req.cookies?.[REFRESH_COOKIE]);
    clearAuthCookies(res);
  }

  // ACC-07 (bonus): request a password reset link by email
  @Public()
  @Post('forgot-password')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Request a password reset link by email (ACC-07). Same response whether or not the email exists',
  })
  @ApiOkResponse({ description: 'Generic message; a link valid for 30 minutes is emailed if the account exists' })
  @ApiBadRequestResponse({ description: 'Invalid email' })
  forgotPassword(@Body() dto: ForgotPasswordDto) {
    return this.authService.forgotPassword(dto);
  }

  // ACC-07 (bonus): set a new password with the emailed token. Logs out every session,
  // so this browser's cookies are cleared too.
  @Public()
  @Post('reset-password')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Reset the password with the emailed token (ACC-07). Single use; all sessions are logged out',
  })
  @ApiNoContentResponse({ description: 'Password reset' })
  @ApiBadRequestResponse({ description: 'Weak password, or invalid, expired or already used token' })
  async resetPassword(@Body() dto: ResetPasswordDto, @Res({ passthrough: true }) res: Response) {
    await this.authService.resetPassword(dto);
    clearAuthCookies(res);
  }

  // ACC-08. Reachable while mustChangePassword is set (that is how the flag gets cleared).
  // The refresh cookie is sent here because its path is /api/auth.
  @AllowPasswordChange()
  @Patch('change-password')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiCookieAuth()
  @ApiOperation({
    summary: 'Change own password (ACC-08). Other sessions are logged out; this one stays',
  })
  @ApiNoContentResponse({ description: 'Password changed' })
  @ApiBadRequestResponse({ description: 'Wrong current password, weak new password, or same as current' })
  @ApiUnauthorizedResponse({ description: 'Not logged in' })
  async changePassword(
    @CurrentUser() user: AuthUser,
    @Body() dto: ChangePasswordDto,
    @Req() req: Request,
  ) {
    await this.authService.changePassword(user.id, dto, req.cookies?.[REFRESH_COOKIE]);
  }

  // ACC-04, ACC-19. Reachable even while mustChangePassword is set.
  @AllowPasswordChange()
  @Get('me')
  @ApiCookieAuth()
  @ApiOperation({ summary: 'The currently logged-in user (role, provider, mustChangePassword)' })
  @ApiOkResponse({ description: 'Current user' })
  @ApiUnauthorizedResponse({ description: 'Not logged in' })
  me(@CurrentUser() user: AuthUser) {
    return { user };
  }

  // ACC-02: Verify email address via link token
  @Public()
  @Get('verify-email')
  @ApiOperation({ summary: 'Verify email address using the token sent on registration (ACC-02)' })
  @ApiOkResponse({ description: 'Email verified' })
  @ApiBadRequestResponse({ description: 'Missing, invalid or expired verification token' })
  verifyEmail(@Query('token') token: string) {
    return this.authService.verifyEmail(token);
  }

  // ACC-02: Resend verification email for an unverified signed-in user
  @AllowPasswordChange()
  @Post('resend-verification')
  @HttpCode(HttpStatus.OK)
  @ApiCookieAuth()
  @ApiOperation({ summary: 'Resend email verification link for the current user (ACC-02)' })
  @ApiOkResponse({ description: 'Verification email sent or user already verified' })
  @ApiUnauthorizedResponse({ description: 'Not logged in' })
  resendVerification(@CurrentUser() user: AuthUser) {
    return this.authService.resendVerification(user.id);
  }
}
