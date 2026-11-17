import { AccountStatus } from '../common/enums';

// ACC-12: comments and reviews written by a deactivated user show this instead of their name
export const DELETED_USER_NAME = 'Deleted user';

/** Name to show publicly for a (populated) author; works when the user is missing or deactivated. */
export function publicUserName(user?: { name?: string; status?: string } | null): string {
  if (!user || user.status === AccountStatus.DEACTIVATED || !user.name) return DELETED_USER_NAME;
  return user.name;
}
