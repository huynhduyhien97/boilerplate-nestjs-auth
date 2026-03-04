import { SetMetadata, createParamDecorator, ExecutionContext } from '@nestjs/common';

export const PERMISSIONS_KEY = 'permissions';
export const ROLES_KEY = 'roles';
export const IS_PUBLIC_KEY = 'isPublic';

/** Mark route as public (no JWT required) */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

/**
 * Require specific permissions (fine-grained RBAC).
 * @example @RequirePermissions('user:read', 'user:update')
 */
export const RequirePermissions = (...permissions: string[]) =>
  SetMetadata(PERMISSIONS_KEY, permissions);

/**
 * Require specific roles (coarse-grained RBAC).
 * @example @RequireRoles('admin', 'system-admin')
 */
export const RequireRoles = (...roles: string[]) =>
  SetMetadata(ROLES_KEY, roles);

/** Inject current authenticated user from request */
export const CurrentUser = createParamDecorator(
  (field: string | undefined, ctx: ExecutionContext) => {
    const request = ctx.switchToHttp().getRequest();
    const user = request.user;
    return field ? user?.[field] : user;
  },
);
