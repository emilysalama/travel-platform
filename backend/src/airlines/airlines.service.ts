import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { FlightStatus, ProviderType } from '../common/enums';
import type { AuthUser } from '../auth/auth-user.interface';
import { assertModeratorOf } from '../auth/ownership';
import { CreateAirlineDto } from './dto/create-airline.dto';
import { UpdateAirlineDto } from './dto/update-airline.dto';
import { Airline, AirlineDocument } from './schemas/airline.schema';
import { UploadsService } from '../uploads/uploads.service';
import { ImageUploadContext } from '../uploads/uploads.constants';
import { Flight, FlightDocument } from '../flights/schemas/flight.schema';
import { SetAirlineBaggagePolicyDto } from './dto/set-airline-baggage-policy.dto';
import { SetAirlineCancellationPolicyDto } from './dto/set-airline-cancellation-policy.dto';

const POLICY_FIELDS =
  'name code logo extraBagPrice maxExtraBagsPerPassenger cancellationPolicy';

@Injectable()
export class AirlinesService {
  constructor(
    @InjectModel(Airline.name)
    private readonly airlineModel: Model<AirlineDocument>,
    @InjectModel(Flight.name)
    private readonly flightModel: Model<FlightDocument>,
    private readonly uploadsService: UploadsService,
  ) {}

  async create(dto: CreateAirlineDto) {
    try {
      const airline = await this.airlineModel.create({
        name: dto.name,
        code: dto.code,
      });
      return airline.toObject();
    } catch (error) {
      if (this.isDuplicateCode(error)) {
        throw new ConflictException('An airline with this code already exists');
      }
      throw error;
    }
  }

  async getPublicById(airlineId: string) {
    if (!Types.ObjectId.isValid(airlineId)) {
      throw new BadRequestException('Invalid airline ID');
    }

    const airline = await this.airlineModel
      .findById(airlineId)
      .select(POLICY_FIELDS)
      .lean()
      .exec();
    if (!airline) throw new NotFoundException('Airline not found');

    return this.toPublic(airline);
  }

  /** FLT-08: the airline's extra-bag price and limit, applied to its Scheduled flights. */
  async setBaggagePolicy(
    airlineId: string,
    dto: SetAirlineBaggagePolicyDto,
    user: AuthUser,
  ) {
    return this.applyPolicy(airlineId, user, {
      extraBagPrice: dto.extraBagPrice,
      maxExtraBagsPerPassenger: dto.maxExtraBagsPerPassenger,
    });
  }

  /** FLT-09: the airline's cancellation tiers, applied to its Scheduled flights. */
  async setCancellationPolicy(
    airlineId: string,
    dto: SetAirlineCancellationPolicyDto,
    user: AuthUser,
  ) {
    const tiers = dto.cancellationPolicy;
    if (!Array.isArray(tiers)) {
      throw new BadRequestException('cancellationPolicy must be an array');
    }
    if (
      new Set(tiers.map((tier) => tier.daysBeforeDeparture)).size !==
      tiers.length
    ) {
      throw new BadRequestException('Cancellation thresholds must be unique');
    }
    return this.applyPolicy(airlineId, user, {
      cancellationPolicy: tiers
        .map((tier) => ({
          daysBeforeDeparture: tier.daysBeforeDeparture,
          refundPercentage: tier.refundPercentage,
        }))
        .sort((a, b) => b.daysBeforeDeparture - a.daysBeforeDeparture),
    });
  }

  /**
   * Saves the policy on the airline and copies it to every future Scheduled
   * flight of that airline, so bookings and cancellations use the airline's rules.
   * Flights created later copy it in FlightsService.createFlight.
   */
  private async applyPolicy(
    airlineId: string,
    user: AuthUser,
    changes: Record<string, unknown>,
  ) {
    if (!Types.ObjectId.isValid(airlineId)) {
      throw new BadRequestException('Invalid airline ID');
    }
    assertModeratorOf(user, ProviderType.AIRLINE, airlineId);

    const airline = await this.airlineModel
      .findByIdAndUpdate(
        airlineId,
        { $set: changes },
        { new: true, runValidators: true },
      )
      .select(POLICY_FIELDS)
      .lean()
      .exec();
    if (!airline) throw new NotFoundException('Assigned airline not found');

    await this.flightModel
      .updateMany(
        {
          airlineId: new Types.ObjectId(airlineId),
          status: FlightStatus.SCHEDULED,
          departureTimeUtc: { $gt: new Date() },
        },
        { $set: changes },
      )
      .exec();

    return this.toPublic(airline);
  }

  private toPublic(airline: {
    _id: unknown;
    name: string;
    code: string;
    logo?: string;
    extraBagPrice?: number;
    maxExtraBagsPerPassenger?: number;
    cancellationPolicy?: Array<{
      daysBeforeDeparture: number;
      refundPercentage: number;
    }>;
  }) {
    return {
      id: String(airline._id),
      name: airline.name,
      code: airline.code,
      ...(airline.logo ? { logo: airline.logo } : {}),
      extraBagPrice: airline.extraBagPrice ?? 0,
      maxExtraBagsPerPassenger: airline.maxExtraBagsPerPassenger ?? 0,
      cancellationPolicy: (airline.cancellationPolicy ?? []).map((tier) => ({
        daysBeforeDeparture: tier.daysBeforeDeparture,
        refundPercentage: tier.refundPercentage,
      })),
    };
  }

  async updateMyAirline(user: AuthUser, dto: UpdateAirlineDto) {
    const airlineId = user.providerId;
    assertModeratorOf(user, ProviderType.AIRLINE, airlineId);

    const changes = Object.fromEntries(
      Object.entries(dto).filter(([, value]) => value !== undefined),
    );
    if (Object.keys(changes).length === 0) {
      throw new BadRequestException(
        'Provide at least one airline field to update',
      );
    }

    try {
      const airline = await this.airlineModel
        .findByIdAndUpdate(
          airlineId,
          { $set: changes },
          {
            new: true,
            runValidators: true,
          },
        )
        .lean()
        .exec();
      if (!airline) throw new NotFoundException('Assigned airline not found');
      return airline;
    } catch (error) {
      if (this.isDuplicateCode(error)) {
        throw new ConflictException('An airline with this code already exists');
      }
      throw error;
    }
  }

  async uploadMyAirlineLogo(user: AuthUser, file: Express.Multer.File) {
    const airlineId = user.providerId;
    assertModeratorOf(user, ProviderType.AIRLINE, airlineId);

    const airline = await this.airlineModel.findById(airlineId).exec();
    if (!airline) throw new NotFoundException('Assigned airline not found');

    const { files } = await this.uploadsService.saveImages(
      ImageUploadContext.AIRLINE_LOGO,
      [file],
    );
    const uploaded = files[0];
    if (!uploaded) {
      throw new BadRequestException('The logo image could not be stored');
    }
    try {
      const updated = await this.airlineModel
        .findByIdAndUpdate(
          airlineId,
          { $set: { logo: uploaded.url } },
          { new: true, runValidators: true },
        )
        .lean()
        .exec();
      if (!updated) throw new NotFoundException('Assigned airline not found');
      return updated;
    } catch (error) {
      await this.uploadsService
        .removeImage(uploaded.filename)
        .catch(() => undefined);
      throw error;
    }
  }

  private isDuplicateCode(error: unknown): boolean {
    return (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      (error as { code?: number }).code === 11000
    );
  }
}
