import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { ACCESS_COOKIE } from '../common/constants';
import { AccountStatus } from '../common/enums';
import { User, UserDocument } from '../users/schemas/user.schema';
import type { AuthenticatedRequest } from './auth-user.interface';
import { ALLOW_PASSWORD_CHANGE_KEY, IS_PUBLIC_KEY } from './decorators';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const targets = [ctx.getHandler(), ctx.getClass()];
    const isPublic = !!this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, targets);
    const allowPasswordChange = !!this.reflector.getAllAndOverride<boolean>(
      ALLOW_PASSWORD_CHANGE_KEY,
      targets,
    );
    const req = ctx.switchToHttp().getRequest<AuthenticatedRequest>();

    const token = req.cookies?.[ACCESS_COOKIE];
    if (!token) {
      if (isPublic) return true;
      throw new UnauthorizedException('Authentication required');
    }

    let userId: string;
    try {
      userId = (await this.jwt.verifyAsync<{ sub: string }>(token)).sub;
    } catch {
      if (isPublic) return true; // bad/expired cookie on a public route = guest
      throw new UnauthorizedException('Invalid or expired session');
    }

    // Per-request status check: role/status changes apply immediately
    let user: UserDocument | null = null;
    try {
      user = await this.userModel.findById(userId);
    } catch {
      user = null;
    }

    if (!user || user.status === AccountStatus.DEACTIVATED) {
      if (isPublic) return true;
      throw new UnauthorizedException('Invalid or expired session');
    }
    if (user.status === AccountStatus.SUSPENDED) {
      if (isPublic) return true;
      throw new ForbiddenException('Account suspended');
    }
    if (!isPublic && user.mustChangePassword && !allowPasswordChange) {
      throw new ForbiddenException('Password change required');
    }

    req.user = {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      providerType: user.providerType,
      providerId: user.providerId?.toString(),
      mustChangePassword: user.mustChangePassword,
    };
    return true;
  }
}
