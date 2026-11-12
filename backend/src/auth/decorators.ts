import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import { Role } from '../common/enums';
import type { AuthenticatedRequest, AuthUser } from './auth-user.interface';

export const IS_PUBLIC_KEY = 'isPublic';
export const ROLES_KEY = 'roles';
export const ALLOW_PASSWORD_CHANGE_KEY = 'allowPasswordChange';

/** Route is open to guests. If a valid cookie is present, the user is still attached. */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

/** Only these roles may call the route (logged-in users only). */
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);

/** Let a user with mustChangePassword=true through (change-password, logout, /auth/me only). */
export const AllowPasswordChange = () => SetMetadata(ALLOW_PASSWORD_CHANGE_KEY, true);

/** Injects request.user (undefined on a @Public() route when nobody is logged in). */
export const CurrentUser = createParamDecorator(
  (field: keyof AuthUser | undefined, ctx: ExecutionContext) => {
    const user = ctx.switchToHttp().getRequest<AuthenticatedRequest>().user;
    return field ? user?.[field] : user;
  },
);
