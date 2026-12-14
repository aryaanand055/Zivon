import { Body, Controller, Delete, Get, HttpCode, NotFoundException, Param, ParseUUIDPipe, Patch, Post, Req } from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";
import { AuditService } from "../audit/audit.service";
import { AuthUser, CurrentUser, Roles } from "../auth/decorators";
import { parse } from "../common/validate";
import { NotificationsService } from "../notifications/notifications.service";
import { PrismaService } from "../prisma/prisma.service";

const create = z.object({
  title: z.string().trim().min(2).max(120), body: z.string().trim().min(2).max(2000),
  publishFrom: z.string().datetime().optional(), publishTo: z.string().datetime().nullable().optional(),
});
const edit = create.partial();

@Roles("ADMIN") @Controller("announcements")
export class AnnouncementsController {
  constructor(private prisma: PrismaService, private audit: AuditService, private notes: NotificationsService) {}

  @Get() list() { return this.prisma.announcement.findMany({ orderBy: { publishFrom: "desc" }, take: 100 }); }

  @Post() async add(@CurrentUser() u: AuthUser, @Body() b: unknown, @Req() req: Request) {
    const i = parse(create, b);
    const a = await this.prisma.announcement.create({ data: { title: i.title, body: i.body, publishFrom: i.publishFrom ? new Date(i.publishFrom) : undefined, publishTo: i.publishTo ? new Date(i.publishTo) : null, createdBy: u.id } });
    await this.audit.log({ actorId: u.id, action: "announcement.create", entityType: "announcement", entityId: a.id, after: i, ip: req.ip });
    // Announcements reach everyone: an in-app notice for every active member, and email unless they turned it off.
    if (a.publishFrom.getTime() <= Date.now()) {
      const members = await this.prisma.person.findMany({ where: { kind: "member", status: "active" }, select: { id: true } });
      for (const m of members) await this.notes.notify({ personId: m.id, type: "announcement", title: a.title, body: a.body, link: "/member", dedupeKey: `announcement:${a.id}:${m.id}` });
    }
    return a;
  }

  @Patch(":id") async update(@CurrentUser() u: AuthUser, @Param("id", ParseUUIDPipe) id: string, @Body() b: unknown, @Req() req: Request) {
    const i = parse(edit, b);
    const before = await this.prisma.announcement.findUnique({ where: { id } });
    if (!before) throw new NotFoundException({ code: "NOT_FOUND", message: "Announcement not found" });
    const a = await this.prisma.announcement.update({ where: { id }, data: { title: i.title, body: i.body, publishFrom: i.publishFrom ? new Date(i.publishFrom) : undefined, publishTo: i.publishTo === undefined ? undefined : i.publishTo ? new Date(i.publishTo) : null } });
    await this.audit.log({ actorId: u.id, action: "announcement.update", entityType: "announcement", entityId: id, before, after: a, ip: req.ip });
    return a;
  }

  /** Ends an announcement now; the row stays for the record. */
  @Delete(":id") @HttpCode(200) async end(@CurrentUser() u: AuthUser, @Param("id", ParseUUIDPipe) id: string, @Req() req: Request) {
    const before = await this.prisma.announcement.findUnique({ where: { id } });
    if (!before) throw new NotFoundException({ code: "NOT_FOUND", message: "Announcement not found" });
    const a = await this.prisma.announcement.update({ where: { id }, data: { publishTo: new Date() } });
    await this.audit.log({ actorId: u.id, action: "announcement.end", entityType: "announcement", entityId: id, ip: req.ip });
    return a;
  }
}
