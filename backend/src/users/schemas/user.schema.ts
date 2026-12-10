import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { AccountStatus, ProviderType, Role } from '../../common/enums';

export type UserDocument = HydratedDocument<User>;

@Schema({ _id: false })
export class RefreshTokenEntry {
  // SHA-256 hash of the refresh token (never store the raw token)
  @Prop({ required: true })
  tokenHash: string;

  // Slides forward on each use (30 min inactivity window)
  @Prop({ required: true })
  expiresAt: Date;
}
export const RefreshTokenEntrySchema = SchemaFactory.createForClass(RefreshTokenEntry);

@Schema({ timestamps: true })
export class User {
  @Prop({ required: true, trim: true })
  name: string;

  @Prop({ required: true, unique: true, lowercase: true, trim: true })
  email: string;

  @Prop({ required: true, select: false })
  passwordHash: string;

  @Prop({ trim: true })
  phone?: string;

  // Must be one of the seeded currency codes (validated in the profile DTO/service)
  @Prop({ uppercase: true, trim: true })
  preferredCurrency?: string;

  @Prop({ type: String, enum: Role, default: Role.USER })
  role: Role;

  @Prop({ type: String, enum: AccountStatus, default: AccountStatus.ACTIVE })
  status: AccountStatus;

  // Moderators only: the single hotel/airline they manage
  @Prop({ type: String, enum: ProviderType })
  providerType?: ProviderType;

  @Prop({ type: Types.ObjectId })
  providerId?: Types.ObjectId;

  // Forced password change after admin reset / moderator creation
  @Prop({ default: false })
  mustChangePassword: boolean;

  @Prop({ default: 0 })
  failedLoginAttempts: number;

  @Prop({ type: Date })
  lockUntil?: Date;

  @Prop({ type: Date })
  consentAcceptedAt?: Date;

  // ACC-02: omitted/undefined counts as verified so existing accounts stay working
  @Prop({ type: Boolean })
  emailVerified?: boolean;

  @Prop({ select: false })
  emailVerificationTokenHash?: string;

  @Prop({ type: Date, select: false })
  emailVerificationExpiresAt?: Date;

  // ACC-07: one reset link at a time (a newer request overwrites the hash); cleared when used
  @Prop({ select: false })
  passwordResetTokenHash?: string;

  @Prop({ type: Date, select: false })
  passwordResetExpiresAt?: Date;

  @Prop({ type: [RefreshTokenEntrySchema], default: [], select: false })
  refreshTokens: RefreshTokenEntry[];

  createdAt: Date;
  updatedAt: Date;
}

export const UserSchema = SchemaFactory.createForClass(User);
