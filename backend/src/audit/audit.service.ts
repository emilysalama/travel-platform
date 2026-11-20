import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { paginate } from '../common/utils/paginate';
import { AuditAction, AuditLog, AuditTargetType } from './schemas/audit-log.schema';
import { QueryAuditLogsDto } from './dto/query-audit-logs.dto';

export interface RecordAdminActionInput {
  actorId: Types.ObjectId;
  action: AuditAction;
  targetType: AuditTargetType;
  targetId: Types.ObjectId;
  details?: Record<string, unknown>;
}

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(@InjectModel(AuditLog.name) private readonly auditLogModel: Model<AuditLog>) {}

  async recordAdminAction(input: RecordAdminActionInput) {
    try {
      return await this.auditLogModel.create({
        actor: input.actorId,
        action: input.action,
        targetType: input.targetType,
        targetId: input.targetId,
        details: input.details,
      });
    } catch (error) {
      this.logger.error(
        `Failed to record admin action ${input.action} for ${input.targetType} ${input.targetId.toString()}`,
        error instanceof Error ? error.stack : undefined,
      );
      return null;
    }
  }

  async list(query: QueryAuditLogsDto) {
    const filter: Record<string, unknown> = {};
    if (query.action) filter.action = query.action;
    if (query.targetType) filter.targetType = query.targetType;

    return paginate(this.auditLogModel, filter, query.page, {
      select: '-__v',
      sort: { createdAt: -1 },
    });
  }

  async getEntry(id: string) {
    if (!Types.ObjectId.isValid(id)) throw new NotFoundException('Audit entry not found');
    const entry = await this.auditLogModel.findById(id).select('-__v').lean().exec();
    if (!entry) throw new NotFoundException('Audit entry not found');
    return entry;
  }
}
