import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { ProviderType, Role } from '../common/enums';
import type { AuthUser } from './auth-user.interface';

type IdLike = { toString(): string } | string;
const sameId = (a?: IdLike, b?: IdLike) => !!a && !!b && String(a) === String(b);

const deny = (asNotFound?: boolean) =>
  asNotFound ? new NotFoundException('Not found') : new ForbiddenException('Access denied');

/**
 * ACC-11: the owner of a resource, or an admin. Pass { asNotFound: true } to answer
 * 404 instead of 403 so private resources do not reveal that they exist.
 */
export function assertOwnerOrAdmin(
  user: AuthUser,
  ownerId: IdLike | undefined,
  opts: { asNotFound?: boolean } = {},
): void {
  if (user.role === Role.ADMIN) return;
  if (!sameId(user.id, ownerId)) throw deny(opts.asNotFound);
}

const MODERATOR_ROLE: Record<ProviderType, Role> = {
  [ProviderType.HOTEL]: Role.HOTEL_MODERATOR,
  [ProviderType.AIRLINE]: Role.AIRLINE_MODERATOR,
};

/**
 * The moderator assigned to exactly this hotel/airline. Admins pass only with
 * { allowAdmin: true } (use it for read endpoints, e.g. FLT-29 / HTL-22 lists).
 */
export function assertModeratorOf(
  user: AuthUser,
  providerType: ProviderType,
  providerId: IdLike | undefined,
  opts: { allowAdmin?: boolean; asNotFound?: boolean } = {},
): void {
  if (opts.allowAdmin && user.role === Role.ADMIN) return;
  const ok =
    user.role === MODERATOR_ROLE[providerType] &&
    user.providerType === providerType &&
    sameId(user.providerId, providerId);
  if (!ok) throw deny(opts.asNotFound);
}
