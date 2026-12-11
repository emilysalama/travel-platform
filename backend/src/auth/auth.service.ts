import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  Optional,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { InjectModel } from '@nestjs/mongoose';
import * as bcrypt from 'bcrypt';
import { createHash, randomBytes } from 'crypto';
import { Model } from 'mongoose';
import {
  BCRYPT_ROUNDS,
  LOCKOUT_MINUTES,
  MAX_FAILED_LOGINS,
  SESSION_INACTIVITY_MINUTES,
} from '../common/constants';
import { AccountStatus, Role } from '../common/enums';
import { MailService } from '../mail/mail.service';
import { User, UserDocument } from '../users/schemas/user.schema';
import { ChangePasswordDto } from './dto/change-password.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import {
  isEmailVerificationRequired,
  isUserEmailVerified,
} from './email-verification.util';

const emailTaken = () =>
  new ConflictException({
    message: 'Email is already registered',
    errors: [{ field: 'email', message: 'Email is already registered' }],
  });

const invalidCredentials = () => new UnauthorizedException('Invalid email or password');

const locked = (until: Date) => {
  const minutes = Math.max(1, Math.ceil((until.getTime() - Date.now()) / 60_000));
  return new HttpException(
    `Account locked after too many failed login attempts. Try again in ${minutes} minute(s).`,
    HttpStatus.TOO_MANY_REQUESTS,
  );
};

// Compared against when the email is unknown, so timing does not reveal it
const DUMMY_HASH = bcrypt.hashSync('dummy-password', BCRYPT_ROUNDS);

const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');
const MAX_SESSIONS = 5;
const EMAIL_VERIFICATION_TTL_MS = 24 * 60 * 60 * 1000;
// ACC-07: reset links expire after 30 minutes
export const PASSWORD_RESET_TTL_MS = 30 * 60 * 1000;
export const FORGOT_PASSWORD_MESSAGE =
  'If an account exists for that email, we have sent a password reset link. It expires in 30 minutes.';

const invalidResetLink = () =>
  new BadRequestException('This reset link is invalid, expired or already used. Request a new one.');

@Injectable()
export class AuthService {
  constructor(
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
    private readonly jwt: JwtService,
    @Optional() private readonly mailService?: MailService,
    @Optional() private readonly config?: ConfigService,
  ) {}

  // ACC-01 + ACC-02: guests always become plain Registered Users (admins are seeded only)
  async register(dto: RegisterDto) {
    // Normalise again in case the pipe does not run with transform: true
    const email = dto.email.trim().toLowerCase();

    if (await this.userModel.exists({ email })) throw emailTaken();

    const passwordHash = await bcrypt.hash(dto.password, BCRYPT_ROUNDS);
    const verificationRequired = isEmailVerificationRequired(this.config);
    const rawVerificationToken = verificationRequired
      ? randomBytes(32).toString('base64url')
      : undefined;

    let user: UserDocument;
    try {
      user = await this.userModel.create({
        name: dto.name.trim(),
        email,
        passwordHash,
        role: Role.USER,
        status: AccountStatus.ACTIVE,
        consentAcceptedAt: new Date(),
        emailVerified: !verificationRequired,
        ...(rawVerificationToken
          ? {
              emailVerificationTokenHash: sha256(rawVerificationToken),
              emailVerificationExpiresAt: new Date(Date.now() + EMAIL_VERIFICATION_TTL_MS),
            }
          : {}),
      });
    } catch (err: any) {
      // Two simultaneous registrations can both pass the exists() check
      if (err?.code === 11000) throw emailTaken();
      throw err;
    }

    if (verificationRequired && rawVerificationToken) {
      this.dispatchVerificationEmail(user.email, user.name, rawVerificationToken);
    }

    return {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      status: user.status,
      emailVerified: isUserEmailVerified(user),
      ...(verificationRequired ? { verificationRequired: true } : {}),
      createdAt: user.createdAt,
    };
  }

  // ACC-02: verify a user's email address using the one-time token link
  async verifyEmail(token: string) {
    const trimmed = token?.trim();
    if (!trimmed) {
      throw new BadRequestException('Verification token is required');
    }

    const tokenHash = sha256(trimmed);
    const user = await this.userModel
      .findOne({
        emailVerificationTokenHash: tokenHash,
        emailVerificationExpiresAt: { $gt: new Date() },
      })
      .select('+emailVerificationTokenHash +emailVerificationExpiresAt');

    if (!user || user.status === AccountStatus.DEACTIVATED) {
      throw new BadRequestException('Invalid or expired verification link');
    }

    // The link stays valid until it expires, so opening it again (a second click,
    // another browser, or React's double effect in dev) is not reported as a failure.
    if (user.emailVerified === true) {
      return {
        verified: true,
        alreadyVerified: true,
        message: 'Your email address is already verified. You can make bookings.',
      };
    }

    await this.userModel.updateOne(
      { _id: user._id },
      { $set: { emailVerified: true } },
    );

    return {
      verified: true,
      message: 'Email address verified. You can now make bookings.',
    };
  }

  // ACC-02: resend a fresh verification link for an authenticated unverified user
  async resendVerification(userId: string) {
    const user = await this.userModel.findById(userId);
    if (!user || user.status === AccountStatus.DEACTIVATED) {
      throw new UnauthorizedException('Invalid or expired session');
    }

    if (isUserEmailVerified(user)) {
      return {
        sent: false,
        alreadyVerified: true,
        message: 'Your email address is already verified.',
      };
    }

    const rawToken = randomBytes(32).toString('base64url');
    await this.userModel.updateOne(
      { _id: user._id },
      {
        $set: {
          emailVerificationTokenHash: sha256(rawToken),
          emailVerificationExpiresAt: new Date(Date.now() + EMAIL_VERIFICATION_TTL_MS),
        },
      },
    );

    this.dispatchVerificationEmail(user.email, user.name, rawToken);

    return {
      sent: true,
      message: 'Verification email sent. Please check your inbox.',
    };
  }

  private dispatchVerificationEmail(email: string, name: string, rawToken: string): void {
    try {
      const baseUrl =
        this.mailService?.getFrontendUrl() ??
        (this.config?.get<string>('FRONTEND_URL') || process.env.FRONTEND_URL || 'http://localhost:3001').replace(/\/+$/, '');
      const verifyUrl = `${baseUrl}/verify-email?token=${encodeURIComponent(rawToken)}`;
      this.mailService?.sendVerificationEmail({ to: email, name, verifyUrl });
    } catch {
      // Fire-and-forget: email failures must never break registration or resend
    }
  }

  // ACC-07: request a reset link by email. The response is the same whether or not
  // the email belongs to an account, so it cannot be used to discover accounts.
  async forgotPassword(dto: ForgotPasswordDto) {
    const email = dto.email.trim().toLowerCase();
    const user = await this.userModel.findOne({ email });

    if (user && user.status !== AccountStatus.DEACTIVATED) {
      const rawToken = randomBytes(32).toString('base64url');
      // Only the hash is stored, one per user: a newer request overwrites it,
      // so every older link stops working.
      await this.userModel.updateOne(
        { _id: user._id },
        {
          $set: {
            passwordResetTokenHash: sha256(rawToken),
            passwordResetExpiresAt: new Date(Date.now() + PASSWORD_RESET_TTL_MS),
          },
        },
      );
      this.dispatchPasswordResetEmail(user.email, user.name, rawToken);
    }

    return { message: FORGOT_PASSWORD_MESSAGE };
  }

  // ACC-07: set a new password with the emailed token. Single use: the token is
  // matched and cleared in one atomic update, so a second request with it fails.
  // All sessions are logged out; a lockout (ACC-05) and a forced change are cleared.
  async resetPassword(dto: ResetPasswordDto): Promise<void> {
    const token = dto.token?.trim();
    if (!token) throw invalidResetLink();

    const passwordHash = await bcrypt.hash(dto.newPassword, BCRYPT_ROUNDS);
    const user = await this.userModel.findOneAndUpdate(
      {
        passwordResetTokenHash: sha256(token),
        passwordResetExpiresAt: { $gt: new Date() },
        status: { $ne: AccountStatus.DEACTIVATED },
      },
      {
        $set: {
          passwordHash,
          mustChangePassword: false,
          failedLoginAttempts: 0,
          refreshTokens: [],
        },
        $unset: { passwordResetTokenHash: '', passwordResetExpiresAt: '', lockUntil: '' },
      },
    );

    if (!user) throw invalidResetLink();
  }

  private dispatchPasswordResetEmail(email: string, name: string, rawToken: string): void {
    try {
      const baseUrl =
        this.mailService?.getFrontendUrl() ??
        (this.config?.get<string>('FRONTEND_URL') || process.env.FRONTEND_URL || 'http://localhost:3001').replace(/\/+$/, '');
      const resetUrl = `${baseUrl}/reset-password?token=${encodeURIComponent(rawToken)}`;
      this.mailService?.sendPasswordResetEmail({ to: email, name, resetUrl });
    } catch {
      // Fire-and-forget: an email failure must not change the response (ACC-07)
    }
  }

  // ACC-04 + ACC-05
  async login(dto: LoginDto) {
    const email = dto.email.trim().toLowerCase();
    const user = await this.userModel.findOne({ email }).select('+passwordHash');

    // Unknown or deactivated (deleted) account: same generic error
    if (!user || user.status === AccountStatus.DEACTIVATED) {
      await bcrypt.compare(dto.password, DUMMY_HASH);
      throw invalidCredentials();
    }

    if (user.lockUntil && user.lockUntil.getTime() > Date.now()) {
      throw locked(user.lockUntil);
    }

    if (!(await bcrypt.compare(dto.password, user.passwordHash))) {
      const updated = await this.userModel.findOneAndUpdate(
        { _id: user._id },
        { $inc: { failedLoginAttempts: 1 } },
        { new: true },
      );
      if (updated && updated.failedLoginAttempts >= MAX_FAILED_LOGINS) {
        const lockUntil = new Date(Date.now() + LOCKOUT_MINUTES * 60_000);
        await this.userModel.updateOne(
          { _id: user._id },
          { $set: { lockUntil, failedLoginAttempts: 0 } },
        );
        throw locked(lockUntil);
      }
      throw invalidCredentials();
    }

    // Only reveal suspension to someone who knows the password
    if (user.status === AccountStatus.SUSPENDED) {
      throw new ForbiddenException('Account suspended');
    }

    // Successful login resets the failure counter
    await this.userModel.updateOne(
      { _id: user._id },
      { $set: { failedLoginAttempts: 0 }, $unset: { lockUntil: '' } },
    );

    const { accessToken, refreshToken } = await this.issueTokens(user);

    return { user: this.toSessionUser(user), accessToken, refreshToken };
  }

  // ACC-19: renew the session. Sliding 30-minute window: each successful refresh
  // pushes the refresh token's expiry forward; the same token keeps being used.
  async refresh(rawRefreshToken?: string) {
    if (!rawRefreshToken) throw new UnauthorizedException('Invalid or expired session');

    const now = new Date();
    const match = {
      refreshTokens: {
        $elemMatch: { tokenHash: sha256(rawRefreshToken), expiresAt: { $gt: now } },
      },
    };

    const user = await this.userModel.findOne(match);
    if (!user || user.status === AccountStatus.DEACTIVATED) {
      throw new UnauthorizedException('Invalid or expired session');
    }
    if (user.status === AccountStatus.SUSPENDED) {
      throw new ForbiddenException('Account suspended');
    }

    // Slide only this session's expiry (positional operator). If it vanished in the
    // meantime (logout, expiry), nothing matches and the refresh is refused.
    const slid = await this.userModel.updateOne(match, {
      $set: {
        'refreshTokens.$.expiresAt': new Date(now.getTime() + SESSION_INACTIVITY_MINUTES * 60_000),
      },
    });
    if (slid.matchedCount === 0) throw new UnauthorizedException('Invalid or expired session');

    // Role comes from the database, so promotions/demotions apply at the next refresh
    const accessToken = await this.jwt.signAsync({ sub: user.id, role: user.role });
    return { user: this.toSessionUser(user), accessToken, refreshToken: rawRefreshToken };
  }

  // ACC-06: end this session. Always succeeds, even with an expired or missing cookie.
  async logout(rawRefreshToken?: string): Promise<void> {
    if (!rawRefreshToken) return;
    const tokenHash = sha256(rawRefreshToken);
    await this.userModel.updateOne(
      { 'refreshTokens.tokenHash': tokenHash },
      { $pull: { refreshTokens: { tokenHash } } },
    );
  }

  // ACC-08: change own password. Keeps the current session, revokes all others.
  async changePassword(
    userId: string,
    dto: ChangePasswordDto,
    rawRefreshToken?: string,
  ): Promise<void> {
    const user = await this.userModel
      .findById(userId)
      .select('+passwordHash +refreshTokens');
    if (!user || user.status === AccountStatus.DEACTIVATED) {
      throw new UnauthorizedException('Invalid or expired session');
    }

    if (!(await bcrypt.compare(dto.currentPassword, user.passwordHash))) {
      throw new BadRequestException({
        message: 'Current password is incorrect',
        errors: [{ field: 'currentPassword', message: 'Current password is incorrect' }],
      });
    }
    if (await bcrypt.compare(dto.newPassword, user.passwordHash)) {
      throw new BadRequestException({
        message: 'New password must be different from the current password',
        errors: [
          { field: 'newPassword', message: 'New password must be different from the current password' },
        ],
      });
    }

    const passwordHash = await bcrypt.hash(dto.newPassword, BCRYPT_ROUNDS);

    // Keep only the session making this request (if its refresh cookie is still valid)
    const currentHash = rawRefreshToken ? sha256(rawRefreshToken) : undefined;
    const keptSessions = (user.refreshTokens ?? [])
      .filter((t) => t.tokenHash === currentHash && t.expiresAt.getTime() > Date.now())
      .map((t) => ({ tokenHash: t.tokenHash, expiresAt: t.expiresAt }));

    await this.userModel.updateOne(
      { _id: user._id },
      { $set: { passwordHash, mustChangePassword: false, refreshTokens: keptSessions } },
    );
  }

  private toSessionUser(user: UserDocument) {
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      status: user.status,
      emailVerified: isUserEmailVerified(user),
      mustChangePassword: user.mustChangePassword,
      providerType: user.providerType,
      providerId: user.providerId,
    };
  }

  // Access token = short-lived JWT. Refresh token = opaque random value,
  // stored only as a SHA-256 hash, sliding 30-minute window.
  private async issueTokens(user: UserDocument) {
    const accessToken = await this.jwt.signAsync({ sub: user.id, role: user.role });
    const refreshToken = randomBytes(48).toString('base64url');
    const now = new Date();
    const entry = {
      tokenHash: sha256(refreshToken),
      expiresAt: new Date(now.getTime() + SESSION_INACTIVITY_MINUTES * 60_000),
    };

    // Mongo cannot $pull and $push the same field in one update
    await this.userModel.updateOne(
      { _id: user._id },
      { $pull: { refreshTokens: { expiresAt: { $lt: now } } } },
    );
    await this.userModel.updateOne(
      { _id: user._id },
      { $push: { refreshTokens: { $each: [entry], $slice: -MAX_SESSIONS } } },
    );

    return { accessToken, refreshToken };
  }
}
