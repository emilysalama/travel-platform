import { ConflictException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import * as bcrypt from 'bcrypt';
import { Model } from 'mongoose';
import { BCRYPT_ROUNDS } from '../common/constants';
import { AccountStatus, Role } from '../common/enums';
import { User, UserDocument } from '../users/schemas/user.schema';
import { RegisterDto } from './dto/register.dto';

const emailTaken = () =>
  new ConflictException({
    message: 'Email is already registered',
    errors: [{ field: 'email', message: 'Email is already registered' }],
  });

@Injectable()
export class AuthService {
  constructor(@InjectModel(User.name) private readonly userModel: Model<UserDocument>) {}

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
}
