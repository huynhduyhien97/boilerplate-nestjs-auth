import {
  Injectable, CanActivate, ExecutionContext, ForbiddenException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PERMISSIONS_KEY, ROLES_KEY } from '../decorators/auth.decorators';
import { __ } from '../helpers/translate.helper';

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredPermissions = this.reflector.getAllAndOverride<string[]>(PERMISSIONS_KEY, [
      context.getHandler(), context.getClass(),
    ]);
    const requiredRoles = this.reflector.getAllAndOverride<string[]>(ROLES_KEY, [
      context.getHandler(), context.getClass(),
    ]);

    if (!requiredPermissions?.length && !requiredRoles?.length) return true;

    const { user } = context.switchToHttp().getRequest();
    const userPermissions: string[] = user?.permissions || [];
    const userRoles: string[] = user?.roles || [];

    // system-admin bypasses all checks
    if (userRoles.includes('system-admin')) return true;

    if (requiredRoles?.length) {
      const hasRole = requiredRoles.some((r) => userRoles.includes(r));
      if (!hasRole) throw new ForbiddenException(__('common.forbidden'));
    }

    if (requiredPermissions?.length) {
      const hasAll = requiredPermissions.every((p) => userPermissions.includes(p));
      if (!hasAll) throw new ForbiddenException(__('common.forbidden'));
    }

    return true;
  }
}
