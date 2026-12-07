export const AUDIT_ACTIONS = [
  "account_suspended",
  "account_reactivated",
  "account_deleted",
  "account_password_reset",
  "provider_deactivated",
  "provider_reactivated",
  "provider_deleted",
  "blog_post_hidden",
  "blog_post_restored",
  "blog_post_deleted",
  "blog_comment_hidden",
  "blog_comment_deleted",
  "review_hidden",
  "review_deleted",
  "itinerary_hidden",
  "itinerary_deleted",
  "report_resolved",
] as const;

export type AuditAction = (typeof AUDIT_ACTIONS)[number];

export const AUDIT_TARGET_TYPES = [
  "user",
  "airline",
  "hotel",
  "blog_post",
  "blog_comment",
  "report",
  "review",
  "itinerary",
] as const;

export type AuditTargetType = (typeof AUDIT_TARGET_TYPES)[number];

export interface AuditLogItem {
  _id?: string;
  id?: string;
  actor: string | { _id?: string; name?: string; email?: string };
  action: AuditAction | string;
  targetType: AuditTargetType | string;
  targetId: string;
  details?: Record<string, unknown>;
  createdAt: string;
}

export interface AuditLogsResponse {
  data: AuditLogItem[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}