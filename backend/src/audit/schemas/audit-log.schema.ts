import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema, Types } from 'mongoose';

export type AuditLogDocument = HydratedDocument<AuditLog>;

export enum AuditAction {
  ACCOUNT_SUSPENDED = 'account_suspended',
  ACCOUNT_REACTIVATED = 'account_reactivated',
  ACCOUNT_DELETED = 'account_deleted',
  ACCOUNT_PASSWORD_RESET = 'account_password_reset',
  PROVIDER_DEACTIVATED = 'provider_deactivated',
  PROVIDER_REACTIVATED = 'provider_reactivated',
  PROVIDER_DELETED = 'provider_deleted',
  BLOG_POST_HIDDEN = 'blog_post_hidden',
  BLOG_POST_RESTORED = 'blog_post_restored',
  BLOG_POST_DELETED = 'blog_post_deleted',
  BLOG_COMMENT_HIDDEN = 'blog_comment_hidden',
  BLOG_COMMENT_DELETED = 'blog_comment_deleted',
  REVIEW_HIDDEN = 'review_hidden',
  REVIEW_DELETED = 'review_deleted',
  ITINERARY_HIDDEN = 'itinerary_hidden',
  ITINERARY_DELETED = 'itinerary_deleted',
  REPORT_RESOLVED = 'report_resolved',
}

export enum AuditTargetType {
  USER = 'user',
  AIRLINE = 'airline',
  HOTEL = 'hotel',
  BLOG_POST = 'blog_post',
  BLOG_COMMENT = 'blog_comment',
  REPORT = 'report',
  REVIEW = 'review',
  ITINERARY = 'itinerary',
}

@Schema({ timestamps: true })
export class AuditLog {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  actor: Types.ObjectId;

  @Prop({ type: String, enum: AuditAction, required: true })
  action: AuditAction;

  @Prop({ type: String, enum: AuditTargetType, required: true })
  targetType: AuditTargetType;

  @Prop({ type: Types.ObjectId, required: true })
  targetId: Types.ObjectId;

  @Prop({ type: MongooseSchema.Types.Mixed })
  details?: Record<string, unknown>;

  createdAt: Date;
}

export const AuditLogSchema = SchemaFactory.createForClass(AuditLog);
AuditLogSchema.index({ createdAt: -1 });
AuditLogSchema.index({ actor: 1, createdAt: -1 });
AuditLogSchema.index({ targetType: 1, targetId: 1, createdAt: -1 });
