import type { Request } from 'express';
import { ProviderType, Role } from '../common/enums';

// What the guards attach to request.user (loaded fresh from the DB on every request)
export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  providerType?: ProviderType;
  providerId?: string;
  mustChangePassword: boolean;
}

export interface AuthenticatedRequest extends Request {
  user?: AuthUser;
}
