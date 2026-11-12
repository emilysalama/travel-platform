import { ConflictException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { CreateReportDto } from './dto/create-report.dto';
import { Report, ReportStatus } from './schemas/report.schema';

@Injectable()
export class ReportsService {
  constructor(@InjectModel(Report.name) private readonly reportModel: Model<Report>) {}

  async create(reporterId: Types.ObjectId, dto: CreateReportDto) {
    const targetId = new Types.ObjectId(dto.targetId);
    const existing = await this.reportModel
      .exists({ reporter: reporterId, targetType: dto.targetType, targetId })
      .exec();
    if (existing) throw new ConflictException('You have already reported this item');

    return this.reportModel.create({
      reporter: reporterId,
      targetType: dto.targetType,
      targetId,
      reason: dto.reason.trim(),
      status: ReportStatus.OPEN,
    });
  }
}
