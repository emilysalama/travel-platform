import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import * as bcrypt from 'bcrypt';
import { Model, Types } from 'mongoose';

import { BCRYPT_ROUNDS } from '../common/constants';
import {
  AccountStatus,
  BookingStatus,
  ProviderType,
  Role,
} from '../common/enums';

import {
  User,
  UserDocument,
} from '../users/schemas/user.schema';

import { Hotel } from '../hotels/schemas/hotel.schema';
import { Airline } from '../airlines/schemas/airline.schema';

import {
  HotelBooking,
  HotelBookingDocument,
} from '../hotel-bookings/schemas/hotel-booking.schema';

import {
  FlightBooking,
  FlightBookingDocument,
} from '../flight-bookings/schemas/flight-booking.schema';

import { NotificationsService } from '../notifications/notifications.service';
import { NotificationType } from '../notifications/schemas/notification.schema';
import { MailService } from '../mail/mail.service';

import { AuditService } from '../audit/audit.service';
import {
  AuditAction,
  AuditTargetType,
} from '../audit/schemas/audit-log.schema';

import {
  CreateProviderModeratorDto,
} from './dto/create-provider-moderator.dto';

import {
  generateTemporaryPassword,
} from './admin-accounts.service';

@Injectable()
export class AdminProvidersService {
  constructor(
    @InjectModel(User.name)
    private readonly userModel: Model<UserDocument>,

    @InjectModel(Hotel.name)
    private readonly hotelModel: Model<Hotel>,

    @InjectModel(Airline.name)
    private readonly airlineModel: Model<Airline>,

    @Optional()
    @InjectModel(HotelBooking.name)
    private readonly hotelBookingModel?: Model<HotelBookingDocument>,

    @Optional()
    private readonly notificationsService?: NotificationsService,

    @Optional()
    private readonly auditService?: AuditService,

    @Optional()
    @InjectModel(FlightBooking.name)
    private readonly flightBookingModel?: Model<FlightBookingDocument>,

    @Optional()
    private readonly mailService?: MailService,
  ) {}

  // ==========================================
  // ACC-13 - CREATE PROVIDER MODERATOR
  // ==========================================

  async createModerator(dto: CreateProviderModeratorDto) {
    const {
      name,
      email,
      providerType,
      providerId,
    } = dto;

    if (!/^[0-9a-fA-F]{24}$/.test(providerId)) {
      throw new BadRequestException('Invalid provider ID');
    }

    if (providerType === ProviderType.HOTEL) {
      const hotel = await this.hotelModel
        .findById(providerId)
        .exec();

      if (!hotel) {
        throw new NotFoundException('Hotel not found');
      }

      if (!hotel.isActive) {
        throw new ConflictException(
          'Cannot assign a moderator to an inactive hotel',
        );
      }
    } else if (providerType === ProviderType.AIRLINE) {
      const airline = await this.airlineModel
        .findById(providerId)
        .exec();

      if (!airline) {
        throw new NotFoundException('Airline not found');
      }

      // Legacy airlines without isActive are treated as active.
      if (airline.isActive === false) {
        throw new ConflictException(
          'Cannot assign a moderator to an inactive airline',
        );
      }
    } else {
      throw new BadRequestException('Invalid provider type');
    }

    const normalizedEmail = email.trim().toLowerCase();

    const existingUser = await this.userModel
      .findOne({ email: normalizedEmail })
      .exec();

    if (existingUser) {
      throw new ConflictException(
        'An account with this email already exists',
      );
    }

    const role =
      providerType === ProviderType.HOTEL
        ? Role.HOTEL_MODERATOR
        : Role.AIRLINE_MODERATOR;

    const temporaryPassword = generateTemporaryPassword();

    const passwordHash = await bcrypt.hash(
      temporaryPassword,
      BCRYPT_ROUNDS,
    );

    try {
      const moderator = await this.userModel.create({
        name: name.trim(),
        email: normalizedEmail,
        passwordHash,
        role,
        status: AccountStatus.ACTIVE,
        providerType,
        providerId: new Types.ObjectId(providerId),
        mustChangePassword: true,
        failedLoginAttempts: 0,
        refreshTokens: [],
      });

      try {
        this.mailService?.sendModeratorInvitationEmail({
          to: moderator.email,
          name: moderator.name,
          providerType: moderator.providerType ?? providerType,
          temporaryPassword,
        });
      } catch {
        // Fire-and-forget: email failures must never break moderator creation
      }

      return {
        id: moderator._id.toString(),
        name: moderator.name,
        email: moderator.email,
        role: moderator.role,
        status: moderator.status,
        providerType: moderator.providerType,
        providerId: moderator.providerId?.toString(),
        mustChangePassword: moderator.mustChangePassword,
        temporaryPassword,
      };
    } catch (error: unknown) {
      if (
        error &&
        typeof error === 'object' &&
        'code' in error &&
        error.code === 11000
      ) {
        throw new ConflictException(
          'An account with this email already exists',
        );
      }

      throw error;
    }
  }

  // ==========================================
  // ACC-15 - HOTEL PROVIDER MANAGEMENT
  // ==========================================

  private validateHotelId(hotelId: string): void {
    if (!/^[0-9a-fA-F]{24}$/.test(hotelId)) {
      throw new BadRequestException('Invalid hotel ID');
    }
  }

  async deactivateHotel(hotelId: string, adminId?: string) {
    this.validateHotelId(hotelId);

    const hotel = await this.hotelModel
      .findById(hotelId)
      .exec();

    if (!hotel) {
      throw new NotFoundException('Hotel not found');
    }

    if (!hotel.isActive) {
      throw new ConflictException(
        'Hotel is already deactivated',
      );
    }

    const updatedHotel = await this.hotelModel
      .findOneAndUpdate(
        {
          _id: hotelId,
          isActive: true,
        },
        {
          $set: { isActive: false },
        },
        {
          new: true,
          runValidators: true,
        },
      )
      .exec();

    if (!updatedHotel) {
      throw new ConflictException(
        'Hotel status changed. Please try again',
      );
    }

    if (adminId && this.auditService) {
      await this.auditService.recordAdminAction({
        actorId: new Types.ObjectId(adminId),
        action: AuditAction.PROVIDER_DEACTIVATED,
        targetType: AuditTargetType.HOTEL,
        targetId: updatedHotel._id as Types.ObjectId,
        details: { isActive: false },
      });
    }

    await this.notifyHotelAffectedParties(
      updatedHotel._id as Types.ObjectId,
      updatedHotel.name,
      false,
    );

    return {
      message: 'Hotel deactivated successfully',
      hotelId: updatedHotel._id.toString(),
      isActive: updatedHotel.isActive,
    };
  }

  async reactivateHotel(hotelId: string, adminId?: string) {
    this.validateHotelId(hotelId);

    const hotel = await this.hotelModel
      .findById(hotelId)
      .exec();

    if (!hotel) {
      throw new NotFoundException('Hotel not found');
    }

    if (hotel.isActive) {
      throw new ConflictException(
        'Hotel is already active',
      );
    }

    const updatedHotel = await this.hotelModel
      .findOneAndUpdate(
        {
          _id: hotelId,
          isActive: false,
        },
        {
          $set: { isActive: true },
        },
        {
          new: true,
          runValidators: true,
        },
      )
      .exec();

    if (!updatedHotel) {
      throw new ConflictException(
        'Hotel status changed. Please try again',
      );
    }

    if (adminId && this.auditService) {
      await this.auditService.recordAdminAction({
        actorId: new Types.ObjectId(adminId),
        action: AuditAction.PROVIDER_REACTIVATED,
        targetType: AuditTargetType.HOTEL,
        targetId: updatedHotel._id as Types.ObjectId,
        details: { isActive: true },
      });
    }

    await this.notifyHotelAffectedParties(
      updatedHotel._id as Types.ObjectId,
      updatedHotel.name,
      true,
    );

    return {
      message: 'Hotel reactivated successfully',
      hotelId: updatedHotel._id.toString(),
      isActive: updatedHotel.isActive,
    };
  }

  // ==========================================
  // ACC-15 - AIRLINE PROVIDER MANAGEMENT
  // ==========================================

  private validateAirlineId(airlineId: string): void {
    if (!/^[0-9a-fA-F]{24}$/.test(airlineId)) {
      throw new BadRequestException('Invalid airline ID');
    }
  }

  async deactivateAirline(
    airlineId: string,
    adminId?: string,
  ) {
    this.validateAirlineId(airlineId);

    const airline = await this.airlineModel
      .findById(airlineId)
      .exec();

    if (!airline) {
      throw new NotFoundException('Airline not found');
    }

    if (airline.isActive === false) {
      throw new ConflictException(
        'Airline is already deactivated',
      );
    }

    // $ne: false supports legacy airlines with no isActive field.
    const updatedAirline = await this.airlineModel
      .findOneAndUpdate(
        {
          _id: airlineId,
          isActive: { $ne: false },
        },
        {
          $set: { isActive: false },
        },
        {
          new: true,
          runValidators: true,
        },
      )
      .exec();

    if (!updatedAirline) {
      throw new ConflictException(
        'Airline status changed. Please try again',
      );
    }

    // ACC-15 - Record the administrator's action.
    if (adminId && this.auditService) {
      await this.auditService.recordAdminAction({
        actorId: new Types.ObjectId(adminId),
        action: AuditAction.PROVIDER_DEACTIVATED,
        targetType: AuditTargetType.AIRLINE,
        targetId: updatedAirline._id as Types.ObjectId,
        details: { isActive: false },
      });
    }

    // ACC-15 - Notify affected moderators and confirmed customers.
    await this.notifyAirlineAffectedParties(
      updatedAirline._id as Types.ObjectId,
      updatedAirline.name,
      false,
    );

    return {
      message: 'Airline deactivated successfully',
      airlineId: updatedAirline._id.toString(),
      isActive: updatedAirline.isActive,
    };
  }

  async reactivateAirline(
    airlineId: string,
    adminId?: string,
  ) {
    this.validateAirlineId(airlineId);

    const airline = await this.airlineModel
      .findById(airlineId)
      .exec();

    if (!airline) {
      throw new NotFoundException('Airline not found');
    }

    // Missing isActive means active, not inactive.
    if (airline.isActive !== false) {
      throw new ConflictException(
        'Airline is already active',
      );
    }

    const updatedAirline = await this.airlineModel
      .findOneAndUpdate(
        {
          _id: airlineId,
          isActive: false,
        },
        {
          $set: { isActive: true },
        },
        {
          new: true,
          runValidators: true,
        },
      )
      .exec();

    if (!updatedAirline) {
      throw new ConflictException(
        'Airline status changed. Please try again',
      );
    }

    // ACC-15 - Record the administrator's action.
    if (adminId && this.auditService) {
      await this.auditService.recordAdminAction({
        actorId: new Types.ObjectId(adminId),
        action: AuditAction.PROVIDER_REACTIVATED,
        targetType: AuditTargetType.AIRLINE,
        targetId: updatedAirline._id as Types.ObjectId,
        details: { isActive: true },
      });
    }

    // ACC-15 - Notify affected moderators and confirmed customers.
    await this.notifyAirlineAffectedParties(
      updatedAirline._id as Types.ObjectId,
      updatedAirline.name,
      true,
    );

    return {
      message: 'Airline reactivated successfully',
      airlineId: updatedAirline._id.toString(),
      isActive: updatedAirline.isActive,
    };
  }

  // ==========================================
  // ACC-15 - AIRLINE NOTIFICATIONS
  // ==========================================

  private async notifyAirlineAffectedParties(
    airlineId: Types.ObjectId,
    airlineName: string,
    isActive: boolean,
  ) {
    if (!this.notificationsService) {
      return;
    }

    // Find active moderators and users with confirmed bookings.
    const [moderators, confirmedBookingUserIds] = await Promise.all([
      this.userModel
        .find({
          providerType: ProviderType.AIRLINE,
          providerId: airlineId,
          role: Role.AIRLINE_MODERATOR,
          status: AccountStatus.ACTIVE,
        })
        .select('_id')
        .lean()
        .exec(),

      this.flightBookingModel
        ? this.flightBookingModel
            .distinct('user', {
              'segments.airlineId': airlineId,
              status: BookingStatus.CONFIRMED,
            })
            .exec()
        : Promise.resolve([]),
    ]);

    const recipients = [
      ...moderators.map(
        (moderator: any) => moderator._id as Types.ObjectId,
      ),
      ...confirmedBookingUserIds,
    ];

    await this.notificationsService.createForUsers(
      recipients,
      {
        type: isActive
          ? NotificationType.PROVIDER_REACTIVATED
          : NotificationType.PROVIDER_SUSPENDED,

        title: isActive
          ? 'Airline reactivated'
          : 'Airline deactivated',

        message: isActive
          ? `Airline ${airlineName} has been reactivated.`
          : `Airline ${airlineName} has been deactivated. Existing confirmed bookings remain valid.`,

        data: {
          providerType: ProviderType.AIRLINE,
          providerId: String(airlineId),
          isActive,
        },
      },
    );
  }

  // ==========================================
  // ACC-15 - HOTEL NOTIFICATIONS
  // ==========================================

  private async notifyHotelAffectedParties(
    hotelId: Types.ObjectId,
    hotelName: string,
    isActive: boolean,
  ) {
    if (!this.notificationsService) {
      return;
    }

    const [moderators, confirmedBookingUserIds] = await Promise.all([
      this.userModel
        .find({
          providerType: ProviderType.HOTEL,
          providerId: hotelId,
          role: Role.HOTEL_MODERATOR,
          status: AccountStatus.ACTIVE,
        })
        .select('_id')
        .lean()
        .exec(),

      this.hotelBookingModel
        ? this.hotelBookingModel
            .distinct('userId', {
              hotelId,
              status: BookingStatus.CONFIRMED,
            })
            .exec()
        : Promise.resolve([]),
    ]);

    const recipients = [
      ...moderators.map(
        (moderator: any) => moderator._id as Types.ObjectId,
      ),
      ...confirmedBookingUserIds,
    ];

    await this.notificationsService.createForUsers(
      recipients,
      {
        type: isActive
          ? NotificationType.PROVIDER_REACTIVATED
          : NotificationType.PROVIDER_SUSPENDED,

        title: isActive
          ? 'Hotel reactivated'
          : 'Hotel deactivated',

        message: isActive
          ? `Hotel ${hotelName} has been reactivated.`
          : `Hotel ${hotelName} has been deactivated. Existing confirmed reservations remain valid.`,

        data: {
          providerType: ProviderType.HOTEL,
          providerId: String(hotelId),
          isActive,
        },
      },
    );
  }
}
