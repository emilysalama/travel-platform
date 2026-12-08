import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import * as bcrypt from 'bcrypt';
import { randomInt } from 'crypto';
import { Model, Types } from 'mongoose';
import { BCRYPT_ROUNDS } from '../common/constants';
import { AccountStatus, Role } from '../common/enums';
import { paginate } from '../common/utils/paginate';
import { User, UserDocument } from '../users/schemas/user.schema';
import { ListAccountsQueryDto } from './dto/list-accounts-query.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { NotificationsService } from '../notifications/notifications.service';
import { NotificationType } from '../notifications/schemas/notification.schema';
import { AuditService } from '../audit/audit.service';
import { AuditAction, AuditTargetType } from '../audit/schemas/audit-log.schema';

const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const DIGITS = '23456789';
const pick = (chars: string) => chars[randomInt(chars.length)];

// 12 characters, always with at least one letter and one digit (ACC-04 password rules)
export function generateTemporaryPassword(): string {
  const chars = [pick(LETTERS), pick(DIGITS), ...Array.from({ length: 10 }, () => pick(LETTERS + DIGITS))];
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const LIST_FIELDS = 'name email role status createdAt providerType providerId';

@Injectable()
export class AdminAccountsService {
  constructor(
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
    @Optional() private readonly notificationsService?: NotificationsService,
    @Optional() private readonly auditService?: AuditService,
  ) {}

  // ACC-14
  async listAccounts(query: ListAccountsQueryDto) {
    const filter: Record<string, any> = {};
    if (query.role) filter.role = query.role;
    if (query.status) filter.status = query.status;
    if (query.search) {
      const rx = new RegExp(escapeRegex(query.search), 'i');
      filter.$or = [{ name: rx }, { email: rx }];
    }

    const result = await paginate(this.userModel, filter, query.page, {
      sort: { createdAt: -1, _id: -1 },
      select: LIST_FIELDS,
    });
    return {
      ...result,
      data: result.data.map((u: any) => ({
        id: String(u._id),
        name: u.name,
        email: u.email,
        role: u.role,
        status: u.status,
        providerType: u.providerType,
        providerId: u.providerId ? String(u.providerId) : undefined,
        createdAt: u.createdAt,
      })),
    };
  }

  // ACC-15 (moderators) + ACC-16 (users). Sessions are revoked so a suspended account is logged out everywhere.
  suspend(id: string, adminId?: string) {
    return this.changeStatus(id, AccountStatus.ACTIVE, AccountStatus.SUSPENDED, adminId);
  }

  reactivate(id: string, adminId?: string) {
    return this.changeStatus(id, AccountStatus.SUSPENDED, AccountStatus.ACTIVE, adminId);
  }

  // ACC-07a: reset a user's or moderator's password to a temporary one
  async resetPassword(id: string, dto: ResetPasswordDto, adminId?: string) {
    this.assertId(id);
    const generated = dto.temporaryPassword === undefined;
    const temporaryPassword = dto.temporaryPassword ?? generateTemporaryPassword();
    const passwordHash = await bcrypt.hash(temporaryPassword, BCRYPT_ROUNDS);

    const result = await this.userModel.updateOne(
      { _id: id, role: { $ne: Role.ADMIN }, status: { $ne: AccountStatus.DEACTIVATED } },
      {
        $set: { passwordHash, mustChangePassword: true, refreshTokens: [], failedLoginAttempts: 0 },
        $unset: { lockUntil: '' },
      },
    );

    if (result.matchedCount === 0) {
      const current = await this.userModel.findById(id);
      if (!current) throw new NotFoundException('Account not found');
      if (current.role === Role.ADMIN) {
        throw new ForbiddenException('Admin passwords cannot be reset here');
      }
      throw new ConflictException('Account is deactivated');
    }

    if (adminId && this.auditService) {
      this.assertId(adminId);
      await this.auditService.recordAdminAction({
        actorId: new Types.ObjectId(adminId),
        action: AuditAction.ACCOUNT_PASSWORD_RESET,
        targetType: AuditTargetType.USER,
        targetId: new Types.ObjectId(id),
        details: { mustChangePassword: true, temporaryPasswordGenerated: generated },
      });
    }

    // The generated password is returned once; a password the admin chose is not echoed back
    return { id, mustChangePassword: true, ...(generated ? { temporaryPassword } : {}) };
  }

  private async changeStatus(
    id: string,
    from: AccountStatus,
    to: AccountStatus,
    adminId?: string,
  ) {
    this.assertId(id);
    const user = await this.userModel.findOneAndUpdate(
      { _id: id, role: { $ne: Role.ADMIN }, status: from },
      { $set: { status: to, refreshTokens: [] } },
      { new: true },
    );
    if (user) {
      if (adminId && this.auditService) {
        this.assertId(adminId);
        await this.auditService.recordAdminAction({
          actorId: new Types.ObjectId(adminId),
          action: to === AccountStatus.SUSPENDED
            ? AuditAction.ACCOUNT_SUSPENDED
            : AuditAction.ACCOUNT_REACTIVATED,
          targetType: AuditTargetType.USER,
          targetId: user._id as Types.ObjectId,
          details: { fromStatus: from, toStatus: to },
        });
      }
      // ACC-16: the user is told about both a suspension and a reactivation
      const suspended = to === AccountStatus.SUSPENDED;
      await this.notificationsService?.createForUser({
        recipientId: user._id as Types.ObjectId,
        type: suspended ? NotificationType.ACCOUNT_SUSPENDED : NotificationType.ACCOUNT_REACTIVATED,
        title: suspended ? 'Account suspended' : 'Account reactivated',
        message: suspended
          ? 'Your account has been suspended. You cannot sign in until an admin reactivates it.'
          : 'Your account has been reactivated. You can sign in again.',
        data: { accountId: String(user._id), status: to },
      });
      return this.toSummary(user);
    }

    // Nothing matched: work out why, so the answer is specific
    const current = await this.userModel.findById(id);
    if (!current) throw new NotFoundException('Account not found');
    if (current.role === Role.ADMIN) {
      throw new ForbiddenException('Admin accounts cannot be suspended or reactivated');
    }
    if (current.status === AccountStatus.DEACTIVATED) {
      throw new ConflictException('Account is deactivated');
    }
    throw new ConflictException(`Account is already ${current.status}`);
  }

  private assertId(id: string) {
    if (!Types.ObjectId.isValid(id)) throw new BadRequestException('Invalid account id');
  }

  private toSummary(user: UserDocument) {
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      status: user.status,
      providerType: user.providerType,
      providerId: user.providerId?.toString(),
      createdAt: user.createdAt,
    };
  }
}
