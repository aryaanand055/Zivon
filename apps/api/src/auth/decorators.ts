import { SetMetadata, createParamDecorator, ExecutionContext } from "@nestjs/common";
import type { Role } from "@zivon/shared";

export interface AuthUser { id: string; role: Role; mustChangePassword: boolean }

export const Public = () => SetMetadata("isPublic", true);
/** Route reachable while a forced password change is pending. */
export const AllowPasswordChange = () => SetMetadata("allowPasswordChange", true);
export const Roles = (...roles: Role[]) => SetMetadata("roles", roles);
export const CurrentUser = createParamDecorator((_: unknown, ctx: ExecutionContext): AuthUser =>
  ctx.switchToHttp().getRequest().user);
