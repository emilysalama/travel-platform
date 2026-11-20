import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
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
import { User, UserDocument } from '../users/schemas/user.schema';
import { ChangePasswordDto } from './dto/change-password.dto';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';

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

@Injectable()
export class AuthService {
  constructor(
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
    private readonly jwt: JwtService,
  ) {}

  // ACC-01: guests always become plain Registered Users (admins are seeded only)
  async register(dto: RegisterDto) {
    // Normalise again in case the pipe does not run with transform: true
    const email = dto.email.trim().toLowerCase();

    if (await this.userModel.exists({ email })) throw emailTaken();

    const passwordHash = await bcrypt.hash(dto.password, BCRYPT_ROUNDS);

    let user: UserDocument;
    try {
      user = await this.userModel.create({
        name: dto.name.trim(),
        email,
        passwordHash,
        role: Role.USER,
        status: AccountStatus.ACTIVE,
        consentAcceptedAt: new Date(),
      });
    } catch (err: any) {
      // Two simultaneous registrations can both pass the exists() check
      if (err?.code === 11000) throw emailTaken();
      throw err;
    }

    return {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      status: user.status,
      createdAt: user.createdAt,
    };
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
