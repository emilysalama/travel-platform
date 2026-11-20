import { Logger } from '@nestjs/common';
import { Model, Types } from 'mongoose';
import { AuditAction, AuditLog, AuditTargetType } from './schemas/audit-log.schema';
import { AuditService } from './audit.service';

describe('AuditService persistence', () => {
  let service: AuditService;
  let auditLogModel: { create: jest.Mock };
  let loggerError: jest.SpyInstance;

  const input = {
    actorId: new Types.ObjectId(),
    action: AuditAction.ACCOUNT_SUSPENDED,
    targetType: AuditTargetType.USER,
    targetId: new Types.ObjectId(),
    details: { reason: 'Testing' },
  };

  beforeEach(() => {
    auditLogModel = { create: jest.fn() };
    service = new AuditService(auditLogModel as unknown as Model<AuditLog>);
    loggerError = jest.spyOn(Logger.prototype, 'error').mockImplementation();
  });

  afterEach(() => jest.restoreAllMocks());

  it('logs and absorbs a failed audit write', async () => {
    const databaseError = new Error('database unavailable');
    auditLogModel.create.mockRejectedValue(databaseError);

    const result = await service.recordAdminAction(input);

    expect(result).toBeNull();
    expect(auditLogModel.create).toHaveBeenCalledWith({
      actor: input.actorId,
      action: input.action,
      targetType: input.targetType,
      targetId: input.targetId,
      details: input.details,
    });
    expect(loggerError).toHaveBeenCalledWith(
      expect.stringContaining('Failed to record admin action account_suspended'),
      databaseError.stack,
    );
  });
});
