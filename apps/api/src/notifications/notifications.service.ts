import { Global, Injectable, Module } from "@nestjs/common";
import { Prisma } from "../generated/prisma/client";
import { PrismaService } from "../prisma/prisma.service";

/** Kinds of notification a member can switch email on or off for. */
export const NOTIFICATION_TYPES = {
  payment: "Payments and receipts",
  membership: "Membership changes",
  expiry: "Membership expiring soon",
  announcement: "Studio announcements",
  achievement: "Achievements and level-ups",
  friend: "Friend requests",
  challenge: "Challenges",
  merch: "Merchandise orders",
} as const;
export type NotificationType = keyof typeof NOTIFICATION_TYPES;

type Db = Prisma.TransactionClient | PrismaService;
export interface NotifyInput {
  personId: string; type: NotificationType; title: string; body?: string; link?: string;
  /** Stops the same reminder going out twice. */
  dedupeKey?: string;
  /** false = in-app only (use when another email, such as the invoice, already goes out). */
  email?: boolean;
}

@Injectable()
export class NotificationsService {
  constructor(private prisma: PrismaService) {}

  /** Adds an in-app notification and, if the member has not turned it off, queues an email. Returns false for a duplicate. */
  async notify(i: NotifyInput, db: Db = this.prisma): Promise<boolean> {
    if (i.dedupeKey && (await db.notification.findUnique({ where: { dedupeKey: i.dedupeKey } }))) return false;
    await db.notification.create({ data: { personId: i.personId, type: i.type, title: i.title, body: i.body, link: i.link, dedupeKey: i.dedupeKey } });
    if (i.email !== false) {
      const [p, pref] = await Promise.all([
        db.person.findUnique({ where: { id: i.personId }, select: { email: true, fullName: true } }),
        db.notificationPref.findUnique({ where: { personId_type: { personId: i.personId, type: i.type } } }),
      ]);
      if (p?.email && (pref?.emailEnabled ?? true))
        await db.emailOutbox.create({ data: { to: p.email, template: "notification", payloadJson: { name: p.fullName, title: i.title, body: i.body ?? null, type: i.type } } });
    }
    return true;
  }

  async list(personId: string) {
    const [items, unread] = await Promise.all([
      this.prisma.notification.findMany({ where: { personId }, orderBy: { createdAt: "desc" }, take: 50 }),
      this.prisma.notification.count({ where: { personId, readAt: null } }),
    ]);
    return { unread, items };
  }

  async markRead(personId: string, ids?: string[]) {
    const r = await this.prisma.notification.updateMany({ where: { personId, readAt: null, ...(ids ? { id: { in: ids } } : {}) }, data: { readAt: new Date() } });
    return { marked: r.count };
  }

  async prefs(personId: string) {
    const rows = await this.prisma.notificationPref.findMany({ where: { personId } });
    return (Object.keys(NOTIFICATION_TYPES) as NotificationType[]).map((type) => ({
      type, label: NOTIFICATION_TYPES[type], emailEnabled: rows.find((r) => r.type === type)?.emailEnabled ?? true,
    }));
  }

  async setPref(personId: string, type: NotificationType, emailEnabled: boolean) {
    await this.prisma.notificationPref.upsert({ where: { personId_type: { personId, type } }, create: { personId, type, emailEnabled }, update: { emailEnabled } });
    return this.prefs(personId);
  }

  /** Reminds members whose membership ends within 7 days. Safe to run often: one reminder per membership. */
  async expiryReminders(today: Date) {
    const limit = new Date(today.getTime() + 7 * 86400_000);
    const subs = await this.prisma.subscription.findMany({ where: { status: "active", endDate: { gte: today, lte: limit }, person: { status: "active" } } });
    let sent = 0;
    for (const s of subs) {
      const end = s.endDate!.toISOString().slice(0, 10);
      const ok = await this.notify({
        personId: s.personId, type: "expiry", dedupeKey: `expiry:${s.id}`, link: "/member/membership",
        title: `${s.packageName} ends on ${end}`, body: "Contact the front desk to renew so your visits aren't interrupted.",
      });
      if (ok) sent++;
    }
    return sent;
  }
}

@Global()
@Module({ providers: [NotificationsService], exports: [NotificationsService] })
export class NotificationsModule {}
