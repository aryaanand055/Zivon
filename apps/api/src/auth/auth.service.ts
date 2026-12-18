import { BadRequestException, ForbiddenException, Injectable, UnauthorizedException } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import bcrypt from "bcryptjs";
import { createHash, randomBytes, randomInt, randomUUID } from "crypto";
import { normalizePhone, passwordProblem, Role } from "@zivon/shared";
import { AuditService } from "../audit/audit.service";
import { PrismaService } from "../prisma/prisma.service";

/** Session length: 1 day by default, 5 days when the person ticks "Remember me". Refreshes keep the same length. */
export const SESSION_DAYS = 1;
export const REMEMBER_DAYS = 5;
const OTP_MINUTES = 10;
const OTP_MAX_ATTEMPTS = 5;
const OTP_MAX_PER_HOUR = 3;
// Compared against when the account does not exist, so response time doesn't reveal which identifiers are real.
const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", 10);
const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

export interface IssuedTokens { access: string; refresh: string; ttlMs: number }

@Injectable()
export class AuthService {
  constructor(private prisma: PrismaService, private jwt: JwtService, private audit: AuditService) {}

  /** Login identifier: email, member code (ZIV-M-0001) or phone. */
  private async findByIdentifier(identifier: string) {
    const id = identifier.trim();
    const where = id.includes("@")
      ? { email: id.toLowerCase() }
      : /^ZIV-M-\d+$/i.test(id)
        ? { member: { memberCode: id.toUpperCase() } }
        : { phone: normalizePhone(id) };
    return this.prisma.person.findFirst({ where, include: { credential: true, staff: true, member: true } });
  }

  private roleOf(p: { staff: { role: string; active: boolean } | null }): Role {
    return p.staff ? (p.staff.role === "admin" ? "ADMIN" : "TRAINER") : "MEMBER";
  }

  async login(identifier: string, password: string, ua?: string, ip?: string, remember = false) {
    const p = await this.findByIdentifier(identifier);
    const ok = await bcrypt.compare(password, p?.credential?.passwordHash ?? DUMMY_HASH);
    if (!p || !p.credential || !ok) throw new UnauthorizedException({ code: "BAD_CREDENTIALS", message: "Wrong ID or password" });
    // Suspended and archived people are blocked (S4). Only told after the password is right, so IDs can't be probed.
    if (p.status !== "active" || (p.staff && !p.staff.active))
      throw new ForbiddenException({ code: "ACCOUNT_UNAVAILABLE", message: "Account unavailable, contact the front desk" });
    await this.prisma.credential.update({ where: { personId: p.id }, data: { lastLoginAt: new Date() } });
    const tokens = await this.issue(p.id, this.roleOf(p), p.credential.tokenVersion, randomUUID(), ua, (remember ? REMEMBER_DAYS : SESSION_DAYS) * 86400_000);
    await this.audit.log({ actorId: p.id, action: "auth.login", entityType: "person", entityId: p.id, ip });
    return { tokens, user: this.sessionUser(p, p.credential.mustChangePassword) };
  }

  sessionUser(p: { id: string; fullName: string; staff: { role: string; active: boolean } | null }, mustChangePassword: boolean) {
    return { id: p.id, fullName: p.fullName, role: this.roleOf(p), mustChangePassword };
  }

  async me(personId: string) {
    const p = await this.prisma.person.findUniqueOrThrow({ where: { id: personId }, include: { credential: true, staff: true, member: true } });
    return { ...this.sessionUser(p, p.credential!.mustChangePassword), memberCode: p.member?.memberCode ?? null };
  }

  private async issue(personId: string, role: Role, tv: number, familyId: string, ua?: string, ttlMs = SESSION_DAYS * 86400_000): Promise<IssuedTokens> {
    const access = await this.jwt.signAsync({ sub: personId, role, tv });
    const refresh = randomBytes(48).toString("base64url");
    await this.prisma.refreshToken.create({
      data: {
        personId, familyId, tokenHash: sha256(refresh), userAgent: ua?.slice(0, 200),
        expiresAt: new Date(Date.now() + ttlMs),
      },
    });
    return { access, refresh, ttlMs };
  }

  /** Rotates the refresh token. Presenting an already-used token revokes the whole family (theft signal). */
  async refresh(raw: string | undefined, ua?: string) {
    const fail = () => new UnauthorizedException({ code: "REFRESH_INVALID", message: "Please log in again" });
    if (!raw) throw fail();
    const t = await this.prisma.refreshToken.findUnique({ where: { tokenHash: sha256(raw) } });
    if (!t) throw fail();
    if (t.revokedAt) {
      await this.prisma.refreshToken.updateMany({ where: { familyId: t.familyId, revokedAt: null }, data: { revokedAt: new Date() } });
      throw fail();
    }
    if (t.expiresAt < new Date()) throw fail();
    const p = await this.prisma.person.findUnique({ where: { id: t.personId }, include: { credential: true, staff: true } });
    if (!p?.credential || p.status !== "active" || (p.staff && !p.staff.active)) throw fail();
    const next = await this.issue(p.id, this.roleOf(p), p.credential.tokenVersion, t.familyId, ua, t.expiresAt.getTime() - t.createdAt.getTime());
    const nextRow = await this.prisma.refreshToken.findUniqueOrThrow({ where: { tokenHash: sha256(next.refresh) } });
    await this.prisma.refreshToken.update({ where: { id: t.id }, data: { revokedAt: new Date(), replacedBy: nextRow.id } });
    return { tokens: next, user: this.sessionUser(p, p.credential.mustChangePassword) };
  }

  async logout(raw: string | undefined) {
    if (!raw) return;
    const t = await this.prisma.refreshToken.findUnique({ where: { tokenHash: sha256(raw) } });
    if (t) await this.prisma.refreshToken.updateMany({ where: { familyId: t.familyId, revokedAt: null }, data: { revokedAt: new Date() } });
  }

  /** Bumps token version and revokes refresh tokens: every other session of the person ends. */
  async revokeAll(personId: string) {
    await this.prisma.credential.update({ where: { personId }, data: { tokenVersion: { increment: 1 } } });
    await this.prisma.refreshToken.updateMany({ where: { personId, revokedAt: null }, data: { revokedAt: new Date() } });
  }

  async changePassword(personId: string, current: string, next: string, ua?: string, ip?: string) {
    const p = await this.prisma.person.findUniqueOrThrow({ where: { id: personId }, include: { credential: true, staff: true } });
    if (!(await bcrypt.compare(current, p.credential!.passwordHash)))
      throw new BadRequestException({ code: "BAD_CURRENT", message: "Current password is wrong" });
    const problem = passwordProblem(next);
    if (problem) throw new BadRequestException({ code: "WEAK_PASSWORD", message: problem });
    if (current === next) throw new BadRequestException({ code: "SAME_PASSWORD", message: "Choose a different password" });
    await this.prisma.credential.update({
      where: { personId },
      data: { passwordHash: await bcrypt.hash(next, 10), mustChangePassword: false },
    });
    await this.revokeAll(personId);
    await this.audit.log({ actorId: personId, action: "auth.password_changed", entityType: "person", entityId: personId, ip });
    const cred = await this.prisma.credential.findUniqueOrThrow({ where: { personId } });
    const tokens = await this.issue(personId, this.roleOf(p), cred.tokenVersion, randomUUID(), ua);
    return { tokens, user: this.sessionUser(p, false) };
  }

  /** Always succeeds from the caller's view, so nobody can probe which IDs exist. */
  async forgot(identifier: string, ip?: string) {
    const p = await this.findByIdentifier(identifier);
    if (!p || !p.credential || p.status !== "active" || !p.email || (p.staff && !p.staff.active)) return;
    const recent = await this.prisma.otpReset.count({ where: { personId: p.id, createdAt: { gt: new Date(Date.now() - 3600_000) } } });
    if (recent >= OTP_MAX_PER_HOUR) return;
    const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
    await this.prisma.otpReset.updateMany({ where: { personId: p.id, usedAt: null }, data: { usedAt: new Date() } });
    await this.prisma.otpReset.create({
      data: { personId: p.id, codeHash: sha256(p.id + code), expiresAt: new Date(Date.now() + OTP_MINUTES * 60_000) },
    });
    await this.prisma.emailOutbox.create({
      data: { to: p.email, template: "password_reset_otp", payloadJson: { name: p.fullName, code, minutes: OTP_MINUTES } },
    });
    await this.audit.log({ actorId: p.id, action: "auth.reset_requested", entityType: "person", entityId: p.id, ip });
  }

  async reset(identifier: string, code: string, newPassword: string, ip?: string) {
    const bad = () => new BadRequestException({ code: "BAD_OTP", message: "Invalid or expired code" });
    const p = await this.findByIdentifier(identifier);
    if (!p || p.status !== "active") throw bad();
    const otp = await this.prisma.otpReset.findFirst({
      where: { personId: p.id, usedAt: null, expiresAt: { gt: new Date() } }, orderBy: { createdAt: "desc" },
    });
    if (!otp || otp.attempts >= OTP_MAX_ATTEMPTS) throw bad();
    if (otp.codeHash !== sha256(p.id + code)) {
      await this.prisma.otpReset.update({ where: { id: otp.id }, data: { attempts: { increment: 1 } } });
      throw bad();
    }
    const problem = passwordProblem(newPassword);
    if (problem) throw new BadRequestException({ code: "WEAK_PASSWORD", message: problem });
    await this.prisma.otpReset.update({ where: { id: otp.id }, data: { usedAt: new Date() } });
    await this.prisma.credential.update({
      where: { personId: p.id },
      data: { passwordHash: await bcrypt.hash(newPassword, 10), mustChangePassword: false },
    });
    await this.revokeAll(p.id);
    await this.audit.log({ actorId: p.id, action: "auth.password_reset", entityType: "person", entityId: p.id, ip });
  }
}
