import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { CreateReportDto } from './dto/create-report.dto';
import { Report, ReportStatus, ReportTargetType } from './schemas/report.schema';
import { ResolveReportDto } from './dto/resolve-report.dto';
import { BlogService } from '../blog/blog.service';
import { AuditService } from '../audit/audit.service';
import { AuditAction, AuditTargetType } from '../audit/schemas/audit-log.schema';
import { PaginationQueryDto } from '../common/dto/pagination-query.dto';
import { paginate } from '../common/utils/paginate';
import { Review } from '../reviews/schemas/review.schema';
import { Itinerary } from '../itineraries/schemas/itinerary.schema';
import { BlogComment } from '../blog/schemas/blog-comment.schema';
import { UsersService } from '../users/users.service';

@Injectable()
export class ReportsService {
  constructor(
    @InjectModel(Report.name) private readonly reportModel: Model<Report>,
    @InjectModel(Review.name) private readonly reviewModel: Model<Review>,
    @InjectModel(Itinerary.name) private readonly itineraryModel: Model<Itinerary>,
    private readonly blogService: BlogService,
    private readonly auditService: AuditService,
    private readonly usersService: UsersService,
    @InjectModel(BlogComment.name) private readonly commentModel: Model<BlogComment>,
  ) {}

  async listOpen(query: PaginationQueryDto) {
    const result = await paginate(this.reportModel, { status: ReportStatus.OPEN }, query.page, {
      select: '-__v', sort: { createdAt: -1 },
      populate: { path: 'reporter', select: 'name email' },
    });
    return { ...result, data: await this.withContentUrls(result.data) };
  }

  /**
   * GEN-10: where the admin can see each reported item. A comment opens its post,
   * a review its hotel page; null when the content no longer exists.
   */
  private async withContentUrls<T extends { targetType: string; targetId: unknown }>(
    reports: T[],
  ): Promise<Array<T & { contentUrl: string | null }>> {
    const idsOf = (type: string) =>
      reports.filter((r) => r.targetType === type).map((r) => r.targetId);
    const commentIds = idsOf(ReportTargetType.COMMENT);
    const reviewIds = idsOf(ReportTargetType.REVIEW);

    const [comments, reviews] = await Promise.all([
      commentIds.length
        ? this.commentModel.find({ _id: { $in: commentIds } }).select('post').lean().exec()
        : Promise.resolve([]),
      reviewIds.length
        ? this.reviewModel.find({ _id: { $in: reviewIds } }).select('hotelId').lean().exec()
        : Promise.resolve([]),
    ]);
    const postOfComment = new Map(
      (comments as Array<{ _id: unknown; post: unknown }>).map((c) => [String(c._id), String(c.post)]),
    );
    const hotelOfReview = new Map(
      (reviews as Array<{ _id: unknown; hotelId: unknown }>).map((r) => [String(r._id), String(r.hotelId)]),
    );

    return reports.map((report) => {
      const id = String(report.targetId);
      let contentUrl: string | null = null;
      if (report.targetType === ReportTargetType.POST) contentUrl = `/blog/${id}`;
      else if (report.targetType === ReportTargetType.ITINERARY) contentUrl = `/explore/itineraries/${id}`;
      else if (report.targetType === ReportTargetType.COMMENT && postOfComment.has(id)) {
        contentUrl = `/blog/${postOfComment.get(id)}`;
      } else if (report.targetType === ReportTargetType.REVIEW && hotelOfReview.has(id)) {
        contentUrl = `/hotels/${hotelOfReview.get(id)}`;
      }
      return { ...report, contentUrl };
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
      } else if (report.targetType === 'review') {
        await this.moderateReview(String(report.targetId), dto.action);
      } else if (report.targetType === 'itinerary') {
        await this.moderateItinerary(String(report.targetId), adminId, dto.action);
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

  async moderateContent(
    adminId: Types.ObjectId,
    targetType: string,
    targetId: string,
    action: 'hide' | 'delete',
  ) {
    if (targetType === 'post') await this.blogService.moderatePost(targetId, adminId, action);
    else if (targetType === 'comment') await this.blogService.moderateComment(targetId, adminId, action);
    else if (targetType === 'review') await this.moderateReview(targetId, action);
    else if (targetType === 'itinerary') await this.moderateItinerary(targetId, adminId, action);
    else throw new BadRequestException(`Moderation for ${targetType} is unavailable until its module is integrated`);

    const auditAction = targetType === 'post'
      ? action === 'hide' ? AuditAction.BLOG_POST_HIDDEN : AuditAction.BLOG_POST_DELETED
      : targetType === 'comment'
        ? action === 'hide' ? AuditAction.BLOG_COMMENT_HIDDEN : AuditAction.BLOG_COMMENT_DELETED
        : targetType === 'review'
          ? action === 'hide' ? AuditAction.REVIEW_HIDDEN : AuditAction.REVIEW_DELETED
          : action === 'hide' ? AuditAction.ITINERARY_HIDDEN : AuditAction.ITINERARY_DELETED;
    await this.auditService.recordAdminAction({
      actorId: adminId, action: auditAction,
      targetType: targetType === 'post'
        ? AuditTargetType.BLOG_POST
        : targetType === 'comment' ? AuditTargetType.BLOG_COMMENT
          : targetType === 'review' ? AuditTargetType.REVIEW : AuditTargetType.ITINERARY,
      targetId: new Types.ObjectId(targetId),
    });
    return { targetType, targetId, action };
  }

  private async moderateReview(id: string, action: 'hide' | 'delete') {
    if (!Types.ObjectId.isValid(id)) throw new NotFoundException('Review not found');
    const review = action === 'hide'
      ? await this.reviewModel.findByIdAndUpdate(id, { $set: { hidden: true } }, { new: true }).exec()
      : await this.reviewModel.findByIdAndDelete(id).exec();
    if (!review) throw new NotFoundException('Review not found');
    return action === 'hide' ? review : { deleted: true as const };
  }

  private async moderateItinerary(id: string, adminId: Types.ObjectId, action: 'hide' | 'delete') {
    if (!Types.ObjectId.isValid(id)) throw new NotFoundException('Itinerary not found');
    if (action === 'hide') {
      const itinerary = await this.itineraryModel.findByIdAndUpdate(
        id,
        { $set: { isHidden: true, hiddenBy: adminId, hiddenAt: new Date() } },
        { new: true },
      ).exec();
      if (!itinerary) throw new NotFoundException('Itinerary not found');
      return itinerary;
    }
    const itinerary = await this.itineraryModel.findByIdAndDelete(id).exec();
    if (!itinerary) throw new NotFoundException('Itinerary not found');
    return { deleted: true as const };
  }

  async create(reporterId: Types.ObjectId, dto: CreateReportDto) {
    const targetId = new Types.ObjectId(dto.targetId);
    if (dto.targetType === 'post' || dto.targetType === 'comment') {
      if (!(await this.blogService.reportTargetExists(dto.targetType, targetId))) {
        throw new NotFoundException('Report target not found');
      }
    } else if (dto.targetType === 'review') {
      const review = await this.reviewModel
        .exists({ _id: targetId, hidden: { $ne: true } })
        .exec();
      if (!review) throw new NotFoundException('Report target not found');
    } else if (dto.targetType === 'itinerary') {
      const deactivatedOwnerIds = await this.usersService.deactivatedUserIds();
      const itinerary = await this.itineraryModel.exists({
        _id: targetId,
        owner: { $nin: deactivatedOwnerIds },
        isPublic: true,
        isHidden: { $ne: true },
      }).exec();
      if (!itinerary) throw new NotFoundException('Report target not found');
    } else {
      throw new BadRequestException('Unsupported report target');
    }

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
