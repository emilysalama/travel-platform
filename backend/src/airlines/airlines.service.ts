import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { ProviderType } from '../common/enums';
import type { AuthUser } from '../auth/auth-user.interface';
import { assertModeratorOf } from '../auth/ownership';
import { CreateAirlineDto } from './dto/create-airline.dto';
import { UpdateAirlineDto } from './dto/update-airline.dto';
import { Airline, AirlineDocument } from './schemas/airline.schema';
import { UploadsService } from '../uploads/uploads.service';
import { ImageUploadContext } from '../uploads/uploads.constants';

@Injectable()
export class AirlinesService {
  constructor(
    @InjectModel(Airline.name)
    private readonly airlineModel: Model<AirlineDocument>,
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
      .select('name code logo')
      .lean()
      .exec();
    if (!airline) throw new NotFoundException('Airline not found');

    return {
      id: String(airline._id),
      name: airline.name,
      code: airline.code,
      ...(airline.logo ? { logo: airline.logo } : {}),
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
