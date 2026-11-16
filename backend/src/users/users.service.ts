import { BadRequestException, Injectable, UnauthorizedException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { AccountStatus } from '../common/enums';
import { Country, CountryDocument } from '../reference/schemas/country.schema';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { User, UserDocument } from './schemas/user.schema';

@Injectable()
export class UsersService {
  constructor(
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
    @InjectModel(Country.name) private readonly countryModel: Model<CountryDocument>,
  ) {}

  // GET /users/me
  async getMe(userId: string) {
    const user = await this.userModel.findById(userId);
    if (!user || user.status === AccountStatus.DEACTIVATED) {
      throw new UnauthorizedException('Invalid or expired session');
    }
    return this.toProfile(user);
  }

  // ACC-09: edit name, phone and preferred currency. Everything is validated before anything is saved.
  async updateMe(userId: string, dto: UpdateProfileDto) {
    const set: Record<string, unknown> = {};
    const unset: Record<string, ''> = {};

    if (dto.name !== undefined) set.name = dto.name.trim();

    if (dto.phone !== undefined) {
      const phone = dto.phone.trim();
      if (phone === '') unset.phone = '';
      else set.phone = phone;
    }

    if (dto.preferredCurrency !== undefined) {
      const code = dto.preferredCurrency.trim().toUpperCase();
      // Only currencies that appear in the seeded country list are supported
      if (!(await this.countryModel.exists({ currency: code }))) {
        throw new BadRequestException({
          message: 'Unsupported currency',
          errors: [{ field: 'preferredCurrency', message: `${code} is not a supported currency` }],
        });
      }
      set.preferredCurrency = code;
    }

    if (Object.keys(set).length === 0 && Object.keys(unset).length === 0) {
      throw new BadRequestException(
        'Provide at least one of: name, phone, preferredCurrency',
      );
    }

    const update: Record<string, unknown> = {};
    if (Object.keys(set).length) update.$set = set;
    if (Object.keys(unset).length) update.$unset = unset;

    const user = await this.userModel.findOneAndUpdate(
      { _id: userId, status: { $ne: AccountStatus.DEACTIVATED } },
      update,
      { new: true },
    );
    if (!user) throw new UnauthorizedException('Invalid or expired session');
    return this.toProfile(user);
  }

  private toProfile(user: UserDocument) {
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      preferredCurrency: user.preferredCurrency,
      role: user.role,
      status: user.status,
      providerType: user.providerType,
      providerId: user.providerId,
      mustChangePassword: user.mustChangePassword,
      createdAt: user.createdAt,
    };
  }
}
