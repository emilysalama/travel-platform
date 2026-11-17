import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import * as bcrypt from 'bcrypt';
import { Model, Types } from 'mongoose';
import { AccountStatus, BookingStatus, Role } from '../common/enums';
import { FlightBooking, FlightBookingDocument } from '../flight-bookings/schemas/flight-booking.schema';
import { HotelBooking, HotelBookingDocument } from '../hotel-bookings/schemas/hotel-booking.schema';
import { Country, CountryDocument } from '../reference/schemas/country.schema';
import { DeactivateAccountDto } from './dto/deactivate-account.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { User, UserDocument } from './schemas/user.schema';

@Injectable()
export class UsersService {
  constructor(
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
    @InjectModel(Country.name) private readonly countryModel: Model<CountryDocument>,
    @InjectModel(FlightBooking.name) private readonly flightBookingModel: Model<FlightBookingDocument>,
    @InjectModel(HotelBooking.name) private readonly hotelBookingModel: Model<HotelBookingDocument>,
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

  // ACC-12: a registered user deactivates their own account (confirmed with their password).
  // Blocked while they still have upcoming Confirmed bookings (flights not yet departed, stays not yet over).
  async deactivateMe(userId: string, dto: DeactivateAccountDto): Promise<void> {
    const user = await this.userModel.findById(userId).select('+passwordHash');
    if (!user || user.status === AccountStatus.DEACTIVATED) {
      throw new UnauthorizedException('Invalid or expired session');
    }
    if (user.role !== Role.USER) {
      throw new ForbiddenException('Only registered users can deactivate their own account');
    }
    if (!(await bcrypt.compare(dto.password, user.passwordHash))) {
      throw new BadRequestException({
        message: 'Password is incorrect',
        errors: [{ field: 'password', message: 'Password is incorrect' }],
      });
    }

    const now = new Date();
    const [flights, hotels] = await Promise.all([
      this.flightBookingModel.countDocuments({
        user: user._id,
        status: BookingStatus.CONFIRMED,
        'segments.departureTime': { $gt: now },
      }),
      this.hotelBookingModel.countDocuments({
        userId: user._id,
        status: BookingStatus.CONFIRMED,
        checkOut: { $gt: now },
      }),
    ]);
    if (flights + hotels > 0) {
      const message =
        'You have upcoming confirmed bookings. Cancel them before deactivating your account.';
      throw new ConflictException({
        message,
        errors: [
          { field: 'bookings', message: `${flights} flight booking(s) and ${hotels} hotel booking(s) are still upcoming` },
        ],
      });
    }

    // Keeps all data (bookings, posts, itineraries) but ends every session; login is refused from now on
    const updated = await this.userModel.findOneAndUpdate(
      { _id: user._id, role: Role.USER, status: AccountStatus.ACTIVE },
      { $set: { status: AccountStatus.DEACTIVATED, refreshTokens: [] } },
    );
    if (!updated) throw new UnauthorizedException('Invalid or expired session');
  }

  // For other modules (posts, public itineraries): ids of deactivated users, to hide their content (ACC-12)
  async deactivatedUserIds(): Promise<Types.ObjectId[]> {
    return (await this.userModel.distinct('_id', {
      status: AccountStatus.DEACTIVATED,
    })) as unknown as Types.ObjectId[];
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
