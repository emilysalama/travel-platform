import { ForbiddenException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { Model } from 'mongoose';
import type { UserDocument } from '../users/schemas/user.schema';

export function isEmailVerificationRequired(config?: ConfigService): boolean {
  const raw =
    config?.get<string>('REQUIRE_EMAIL_VERIFICATION') ??
    process.env.REQUIRE_EMAIL_VERIFICATION;
  return raw?.trim().toLowerCase() === 'true';
}

/**
 * Existing users created before ACC-02 have no emailVerified field (undefined)
 * and count as verified so existing accounts and test flows continue working.
 */
export function isUserEmailVerified(
  user: { emailVerified?: boolean } | null | undefined,
): boolean {
  return user?.emailVerified !== false;
}

export async function assertEmailVerified(
  userModel: Model<UserDocument> | undefined,
  userId: string,
  config?: ConfigService,
): Promise<void> {
  if (!isEmailVerificationRequired(config) || !userModel) return;

  const user = await userModel
    .findById(userId)
    .select('emailVerified')
    .lean()
    .exec();

  if (user && !isUserEmailVerified(user)) {
    throw new ForbiddenException(
      'Please verify your email address before making a booking.',
    );
  }
}
