import * as bcrypt from 'bcrypt';
import { config } from 'dotenv';
import mongoose from 'mongoose';
import type { Model } from 'mongoose';
import {
  BCRYPT_ROUNDS,
  PASSWORD_MESSAGE,
  PASSWORD_REGEX,
} from '../common/constants';
import { AccountStatus, Role } from '../common/enums';
import { User, UserSchema } from '../users/schemas/user.schema';

export type SeedResult = 'created' | 'exists' | 'reset';

/**
 * ACC-18: create the platform admin. Safe to run any number of times (shared Atlas DB):
 * - no account with this email  -> created
 * - an admin already exists     -> left untouched ("exists"), password NOT overwritten
 * - resetPassword: true         -> that admin gets the .env password, is re-activated,
 *                                  unlocked and signed out everywhere ("reset")
 * - the email belongs to a non-admin -> throws; we never promote an existing account
 */
export async function seedAdmin(
  userModel: Model<User>,
  opts: { email: string; password: string; resetPassword?: boolean },
): Promise<SeedResult> {
  const email = opts.email.trim().toLowerCase();
  const passwordHash = await bcrypt.hash(opts.password, BCRYPT_ROUNDS);

  // Atomic upsert: two people running the script at once cannot create two admins
  const res = await userModel.updateOne(
    { email },
    {
      $setOnInsert: {
        name: 'Platform Admin',
        passwordHash,
        role: Role.ADMIN,
        status: AccountStatus.ACTIVE,
        mustChangePassword: false,
        failedLoginAttempts: 0,
        refreshTokens: [],
        consentAcceptedAt: new Date(),
      },
    },
    { upsert: true },
  );
  if (res.upsertedCount > 0) return 'created';

  const existing = await userModel.findOne({ email });
  if (!existing || existing.role !== Role.ADMIN) {
    throw new Error(
      `An account with email ${email} already exists and is not an admin. ` +
        'Use a different ADMIN_EMAIL; the script never promotes an existing account.',
    );
  }

  if (opts.resetPassword) {
    await userModel.updateOne(
      { _id: existing._id },
      {
        $set: {
          passwordHash,
          status: AccountStatus.ACTIVE,
          mustChangePassword: false,
          failedLoginAttempts: 0,
          refreshTokens: [],
        },
        $unset: { lockUntil: '' },
      },
    );
    return 'reset';
  }
  return 'exists';
}

async function main() {
  config(); // load backend/.env (run from the backend folder)

  const uri = process.env.MONGODB_URI;
  const email = process.env.ADMIN_EMAIL;
  const password = process.env.ADMIN_PASSWORD;
  const resetPassword = process.argv.includes('--reset-password');

  if (!uri) throw new Error('MONGODB_URI is not set in backend/.env');
  if (!email || !/^\S+@\S+\.\S+$/.test(email)) {
    throw new Error('ADMIN_EMAIL is missing or is not a valid email in backend/.env');
  }
  if (!password || !PASSWORD_REGEX.test(password)) {
    throw new Error(`ADMIN_PASSWORD in backend/.env is invalid. ${PASSWORD_MESSAGE}`);
  }

  await mongoose.connect(uri);
  try {
    const userModel = mongoose.model(User.name, UserSchema);
    const result = await seedAdmin(userModel, { email, password, resetPassword });
    const messages: Record<SeedResult, string> = {
      created: `Admin created: ${email.toLowerCase()}`,
      exists: `Admin already exists: ${email.toLowerCase()} (nothing changed; use --reset-password to reset it)`,
      reset: `Admin password reset and account unlocked: ${email.toLowerCase()}`,
    };
    console.log(messages[result]);
  } finally {
    await mongoose.disconnect();
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error(`Seed failed: ${err.message}`);
    process.exit(1);
  });
}
