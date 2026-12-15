import { CanActivate, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { JwtService } from "@nestjs/jwt";
import type { Role } from "@zivon/shared";
import { PrismaService } from "../prisma/prisma.service";
import { AuthUser } from "./decorators";

export const ACCESS_COOKIE = "zivon_at";

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private reflector: Reflector, private jwt: JwtService, private prisma: PrismaService) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const targets = [ctx.getHandler(), ctx.getClass()];
    if (this.reflector.getAllAndOverride<boolean>("isPublic", targets)) return true;
    const req = ctx.switchToHttp().getRequest();
    const bearer = (req.headers.authorization as string | undefined)?.replace(/^Bearer /, "");
    const token = req.cookies?.[ACCESS_COOKIE] ?? bearer;
    if (!token) throw new UnauthorizedException({ code: "NO_TOKEN", message: "Not logged in" });

    let payload: { sub: string; tv: number };
    try { payload = await this.jwt.verifyAsync(token); }
    catch { throw new UnauthorizedException({ code: "TOKEN_EXPIRED", message: "Session expired" }); }

    // One cheap lookup per request makes suspension, archiving and password changes take effect immediately.
    const p = await this.prisma.person.findUnique({
      where: { id: payload.sub },
      include: { credential: true, staff: true },
    });
    if (!p || !p.credential || p.credential.tokenVersion !== payload.tv || p.status !== "active" || (p.staff && !p.staff.active))
      throw new UnauthorizedException({ code: "TOKEN_REVOKED", message: "Session no longer valid" });

    const role: Role = p.staff ? (p.staff.role === "admin" ? "ADMIN" : "TRAINER") : "MEMBER";
    const user: AuthUser = { id: p.id, role, mustChangePassword: p.credential.mustChangePassword };
    req.user = user;

    if (user.mustChangePassword && !this.reflector.getAllAndOverride<boolean>("allowPasswordChange", targets))
      throw new ForbiddenException({ code: "PASSWORD_CHANGE_REQUIRED", message: "Change your password first" });
    return true;
  }
}

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private reflector: Reflector) {}
  canActivate(ctx: ExecutionContext): boolean {
    const roles = this.reflector.getAllAndOverride<Role[]>("roles", [ctx.getHandler(), ctx.getClass()]);
    if (!roles?.length) return true;
    const user = ctx.switchToHttp().getRequest().user as AuthUser | undefined;
    if (!user || !roles.includes(user.role)) throw new ForbiddenException({ code: "FORBIDDEN", message: "Not allowed" });
    return true;
  }
}
