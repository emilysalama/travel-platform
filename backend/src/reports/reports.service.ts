import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { CreateReportDto } from './dto/create-report.dto';
import { Report, ReportStatus } from './schemas/report.schema';
import { ResolveReportDto } from './dto/resolve-report.dto';
import { BlogService } from '../blog/blog.service';
import { AuditService } from '../audit/audit.service';
import { AuditAction, AuditTargetType } from '../audit/schemas/audit-log.schema';
import { PaginationQueryDto } from '../common/dto/pagination-query.dto';
import { paginate } from '../common/utils/paginate';

@Injectable()
export class ReportsService {
  constructor(
    @InjectModel(Report.name) private readonly reportModel: Model<Report>,
    private readonly blogService: BlogService,
    private readonly auditService: AuditService,
  ) {}

  async listOpen(query: PaginationQueryDto) {
    return paginate(this.reportModel, { status: ReportStatus.OPEN }, query.page, {
      select: '-__v', sort: { createdAt: -1 },
      populate: { path: 'reporter', select: 'name email' },
    });
  }

  async resolve(adminId: Types.ObjectId, reportId: string, dto: ResolveReportDto) {
    if (!Types.ObjectId.isValid(reportId)) throw new NotFoundException('Open report not found');
    const report = await this.reportModel.findOne({ _id: reportId, status: ReportStatus.OPEN }).exec();
    if (!report) throw new NotFoundException('Open report not found');

    if (dto.action !== 'dismiss') {
      if (report.targetType === 'post') {
        await this.blogService.moderatePost(String(report.targetId), adminId, dto.action);
      } else if (report.targetType === 'comment') {
        await this.blogService.moderateComment(String(report.targetId), adminId, dto.action);
      } else {
        throw new BadRequestException(`Moderation for ${report.targetType} is unavailable until its module is integrated`);
      }
    }

    const status = dto.action === 'dismiss' ? ReportStatus.DISMISSED
      : dto.action === 'hide' ? ReportStatus.HIDDEN : ReportStatus.DELETED;
    report.status = status;
    report.resolvedBy = adminId;
    report.resolvedAt = new Date();
    await report.save();
    await this.auditService.recordAdminAction({
      actorId: adminId,
      action: AuditAction.REPORT_RESOLVED,
      targetType: AuditTargetType.REPORT,
      targetId: report._id as Types.ObjectId,
      details: { resolution: dto.action, contentType: report.targetType, contentId: String(report.targetId) },
    });
    return report;
  }

  async moderateContent(adminId: Types.ObjectId, targetType: string, targetId: string, action: 'hide' | 'delete') {
    if (targetType === 'post') await this.blogService.moderatePost(targetId, adminId, action);
    else if (targetType === 'comment') await this.blogService.moderateComment(targetId, adminId, action);
    else throw new BadRequestException(`Moderation for ${targetType} is unavailable until its module is integrated`);

    const auditAction = targetType === 'post'
      ? action === 'hide' ? AuditAction.BLOG_POST_HIDDEN : AuditAction.BLOG_POST_DELETED
      : action === 'hide' ? AuditAction.BLOG_COMMENT_HIDDEN : AuditAction.BLOG_COMMENT_DELETED;
    await this.auditService.recordAdminAction({
      actorId: adminId, action: auditAction,
      targetType: targetType === 'post' ? AuditTargetType.BLOG_POST : AuditTargetType.BLOG_COMMENT,
      targetId: new Types.ObjectId(targetId),
    });
    return { targetType, targetId, action };
  }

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
