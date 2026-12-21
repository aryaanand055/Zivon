import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { addDays, isoDate, netPaid, todayIst } from "../common/billing";
import { PrismaService } from "../prisma/prisma.service";
import { Report, REPORT_KEYS, REPORT_LIST } from "./reports.defs";

const IST = 330 * 60_000;
const istDay = (d: Date) => isoDate(new Date(d.getTime() + IST));
const istHour = (d: Date) => new Date(d.getTime() + IST).getUTCHours();
const sum = (a: number[]) => a.reduce((t, n) => t + n, 0);
const pct = (n: number, d: number) => (d ? Math.round((n / d) * 1000) / 10 : 0);

export type Period = { from: string; to: string };

@Injectable()
export class ReportsService {
  constructor(private prisma: PrismaService) {}

  list() { return REPORT_LIST; }

  /** Validates a period (inclusive IST dates). Defaults to the current month so far. */
  period(from?: string, to?: string): Period {
    const today = todayIst();
    const f = from ?? isoDate(new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1)));
    const t = to ?? isoDate(today);
    for (const d of [f, t]) if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || isNaN(Date.parse(d))) throw new BadRequestException({ code: "VALIDATION", message: "Dates must be YYYY-MM-DD" });
    if (f > t) throw new BadRequestException({ code: "VALIDATION", message: "'from' is after 'to'" });
    if (Date.parse(t) - Date.parse(f) > 366 * 86400_000) throw new BadRequestException({ code: "VALIDATION", message: "Pick a period of at most one year" });
    return { from: f, to: t };
  }

  async build(key: string, p: Period): Promise<Report> {
    if (!REPORT_KEYS.includes(key)) throw new NotFoundException({ code: "NOT_FOUND", message: "Unknown report" });
    const fn = (this as any)[key.replace(/-(\w)/g, (_: string, c: string) => c.toUpperCase())] as (p: Period) => Promise<Report>;
    return fn.call(this, p);
  }

  private bounds(p: Period) {
    return { start: new Date(Date.parse(p.from + "T00:00:00Z") - IST), end: new Date(Date.parse(p.to + "T00:00:00Z") + 86400_000 - IST) };
  }
  private days(p: Period) {
    const out: string[] = [];
    for (let d = new Date(p.from + "T00:00:00Z"); isoDate(d) <= p.to; d = addDays(d, 1)) out.push(isoDate(d));
    return out;
  }
  private sub(p: Period, info: { title: string; description: string; usesPeriod: boolean }) {
    return info.usesPeriod ? `${p.from} to ${p.to}` : `As of ${isoDate(todayIst())}`;
  }
  private head(key: string, p: Period) {
    const i = REPORT_LIST.find((r) => r.key === key)!;
    return { key, title: i.title, subtitle: this.sub(p, i) };
  }

  async revenue(p: Period): Promise<Report> {
    const { start, end } = this.bounds(p);
    const [pays, refunds] = await Promise.all([
      this.prisma.payment.findMany({ where: { status: "recorded", receivedAt: { gte: start, lt: end } }, select: { amountPaise: true, receivedAt: true } }),
      this.prisma.refund.findMany({ where: { issuedAt: { gte: start, lt: end }, payment: { status: "recorded" } }, select: { amountPaise: true, issuedAt: true } }),
    ]);
    const rows = this.days(p).map((day) => {
      const a = pays.filter((x) => istDay(x.receivedAt) === day), r = refunds.filter((x) => istDay(x.issuedAt) === day);
      const collected = sum(a.map((x) => x.amountPaise)), refunded = sum(r.map((x) => x.amountPaise));
      return { day, payments: a.length, collected, refunded, net: collected - refunded };
    });
    const collected = sum(rows.map((r) => r.collected)), refunded = sum(rows.map((r) => r.refunded));
    return {
      ...this.head("revenue", p),
      columns: [{ key: "day", label: "Date", type: "date" }, { key: "payments", label: "Payments", type: "int" }, { key: "collected", label: "Collected", type: "money" }, { key: "refunded", label: "Refunded", type: "money" }, { key: "net", label: "Net", type: "money" }],
      rows, totals: [{ label: "Collected", value: collected, type: "money" }, { label: "Refunded", value: refunded, type: "money" }, { label: "Net revenue", value: collected - refunded, type: "money" }],
    };
  }

  async paymentsByMethod(p: Period): Promise<Report> {
    const { start, end } = this.bounds(p);
    const pays = await this.prisma.payment.findMany({ where: { status: "recorded", receivedAt: { gte: start, lt: end } }, include: { refunds: true } });
    const rows = (["cash", "upi", "credit_card", "debit_card", "card", "bank", "other"] as const).map((m) => {
      const a = pays.filter((x) => x.method === m);
      const collected = sum(a.map((x) => x.amountPaise)), refunded = sum(a.flatMap((x) => x.refunds.map((r) => r.amountPaise)));
      return { method: m === "upi" ? "UPI" : m === "card" ? "CARD (EARLIER ENTRIES)" : m.toUpperCase().replace("_", " "), payments: a.length, collected, refunded, net: collected - refunded };
    });
    const total = sum(rows.map((r) => r.net));
    return {
      ...this.head("payments-by-method", p),
      columns: [{ key: "method", label: "Method", type: "text" }, { key: "payments", label: "Payments", type: "int" }, { key: "collected", label: "Collected", type: "money" }, { key: "refunded", label: "Refunded", type: "money" }, { key: "net", label: "Net", type: "money" }],
      rows, totals: [{ label: "Net collected", value: total, type: "money" }, { label: "Payments", value: sum(rows.map((r) => r.payments)), type: "int" }],
    };
  }

  async gstRegister(p: Period): Promise<Report> {
    const { start, end } = this.bounds(p);
    const inv = await this.prisma.invoice.findMany({
      where: { issuedAt: { gte: start, lt: end } }, orderBy: [{ fy: "asc" }, { seq: "asc" }],
      include: { payment: { include: {
        subscription: { include: { person: { select: { fullName: true, member: { select: { memberCode: true } } } } } },
        merchOrder: { include: { lines: { select: { name: true, qty: true } }, person: { select: { fullName: true, member: { select: { memberCode: true } } } } } },
      } } },
    });
    const rows = inv.map((i) => {
      const voided = i.payment.status === "voided";
      // An invoice is for a membership payment or, since merchandise sales, for a merch order.
      const who = i.payment.subscription?.person ?? i.payment.merchOrder?.person;
      const item = i.payment.subscription?.packageName ?? (i.payment.merchOrder ? i.payment.merchOrder.lines.map((l) => `${l.name} x${l.qty}`).join(", ") : "");
      return {
        number: i.invoiceNumber, date: istDay(i.issuedAt), member: who?.fullName ?? "", code: who?.member?.memberCode ?? null,
        item, rate: i.gstRateBp / 100, taxable: i.taxablePaise, cgst: i.cgstPaise, sgst: i.sgstPaise, total: i.totalPaise, status: voided ? "VOID" : "Valid",
      };
    });
    const valid = inv.filter((i) => i.payment.status !== "voided");
    return {
      ...this.head("gst-register", p),
      columns: [{ key: "number", label: "Invoice no", type: "text" }, { key: "date", label: "Date", type: "date" }, { key: "member", label: "Member", type: "text" }, { key: "code", label: "Member ID", type: "text" }, { key: "item", label: "Item", type: "text" },
        { key: "rate", label: "GST %", type: "int" }, { key: "taxable", label: "Taxable", type: "money" }, { key: "cgst", label: "CGST", type: "money" }, { key: "sgst", label: "SGST", type: "money" }, { key: "total", label: "Total", type: "money" }, { key: "status", label: "Status", type: "text" }],
      rows, totals: [{ label: "Taxable value", value: sum(valid.map((i) => i.taxablePaise)), type: "money" }, { label: "CGST", value: sum(valid.map((i) => i.cgstPaise)), type: "money" }, { label: "SGST", value: sum(valid.map((i) => i.sgstPaise)), type: "money" }, { label: "Invoice total", value: sum(valid.map((i) => i.totalPaise)), type: "money" }],
    };
  }

  async memberships(p: Period): Promise<Report> {
    const today = todayIst();
    const subs = await this.prisma.subscription.findMany({
      where: { OR: [{ status: "active" }, { status: "expired", endDate: { gte: addDays(today, -30) } }] },
      include: { person: { select: { fullName: true, phone: true, member: { select: { memberCode: true } } } } }, orderBy: { endDate: "asc" },
    });
    const rows = subs.map((s) => {
      const left = s.endDate ? Math.round((s.endDate.getTime() - today.getTime()) / 86400_000) : null;
      const group = s.status === "expired" ? "Expired (last 30 days)" : left !== null && left <= 30 ? "Expiring in 30 days" : "Active";
      return { group, member: s.person.fullName, code: s.person.member?.memberCode ?? null, phone: s.person.phone, package: s.packageName, start: isoDate(s.startDate), end: s.endDate ? isoDate(s.endDate) : null, daysLeft: s.status === "expired" ? null : left };
    }).sort((a, b) => a.group.localeCompare(b.group) || String(a.end).localeCompare(String(b.end)));
    const n = (g: string) => rows.filter((r) => r.group === g).length;
    return {
      ...this.head("memberships", p),
      columns: [{ key: "group", label: "Group", type: "text" }, { key: "member", label: "Member", type: "text" }, { key: "code", label: "Member ID", type: "text" }, { key: "phone", label: "Phone", type: "text" }, { key: "package", label: "Package", type: "text" }, { key: "start", label: "Start", type: "date" }, { key: "end", label: "End", type: "date" }, { key: "daysLeft", label: "Days left", type: "int" }],
      rows, totals: [{ label: "Active (incl. expiring)", value: n("Active") + n("Expiring in 30 days"), type: "int" }, { label: "Expiring in 30 days", value: n("Expiring in 30 days"), type: "int" }, { label: "Expired in last 30 days", value: n("Expired (last 30 days)"), type: "int" }],
    };
  }

  async balances(p: Period): Promise<Report> {
    const subs = await this.prisma.subscription.findMany({
      where: { status: { in: ["pending", "scheduled", "active", "paused", "expired", "exhausted"] }, priceFinalPaise: { gt: 0 }, isComplimentary: false },
      include: { payments: { include: { refunds: true } }, person: { select: { fullName: true, phone: true, member: { select: { memberCode: true } } } } },
    });
    const rows = subs.map((s) => ({ s, paid: netPaid(s.payments) })).filter((x) => x.s.priceFinalPaise - x.s.writtenOffPaise - x.paid > 0)
      .map(({ s, paid }) => ({ member: s.person.fullName, code: s.person.member?.memberCode ?? null, phone: s.person.phone, package: s.packageName, status: s.status, price: s.priceFinalPaise, paid, due: s.priceFinalPaise - s.writtenOffPaise - paid }))
      .sort((a, b) => b.due - a.due);
    return {
      ...this.head("balances", p),
      columns: [{ key: "member", label: "Member", type: "text" }, { key: "code", label: "Member ID", type: "text" }, { key: "phone", label: "Phone", type: "text" }, { key: "package", label: "Package", type: "text" }, { key: "status", label: "Status", type: "text" }, { key: "price", label: "Price", type: "money" }, { key: "paid", label: "Paid", type: "money" }, { key: "due", label: "Due", type: "money" }],
      rows, totals: [{ label: "Total due", value: sum(rows.map((r) => r.due)), type: "money" }, { label: "Memberships with a balance", value: rows.length, type: "int" }],
    };
  }

  private visits(p: Period) {
    const { start, end } = this.bounds(p);
    return this.prisma.attendanceSession.findMany({ where: { checkInAt: { gte: start, lt: end }, status: { not: "voided" }, person: { staff: null } }, select: { personId: true, checkInAt: true, isFirstOfDay: true } });
  }

  async attendance(p: Period): Promise<Report> {
    const v = await this.visits(p);
    const rows = this.days(p).map((day) => {
      const a = v.filter((x) => istDay(x.checkInAt) === day);
      return { day, weekday: new Date(day + "T00:00:00Z").toLocaleDateString("en-IN", { weekday: "short", timeZone: "UTC" }), members: new Set(a.map((x) => x.personId)).size, checkins: a.length };
    });
    const open = rows.filter((r) => r.checkins > 0);
    return {
      ...this.head("attendance", p),
      columns: [{ key: "day", label: "Date", type: "date" }, { key: "weekday", label: "Day", type: "text" }, { key: "members", label: "Members", type: "int" }, { key: "checkins", label: "Check-ins", type: "int" }],
      rows, totals: [{ label: "Check-ins", value: sum(rows.map((r) => r.checkins)), type: "int" }, { label: "Distinct members", value: new Set(v.map((x) => x.personId)).size, type: "int" }, { label: "Average members per busy day", value: open.length ? Math.round(sum(open.map((r) => r.members)) / open.length) : 0, type: "int" }],
    };
  }

  async peakHours(p: Period): Promise<Report> {
    const v = await this.visits(p);
    const nDays = this.days(p).length;
    const rows = Array.from({ length: 24 }, (_, h) => h).map((h) => {
      const c = v.filter((x) => istHour(x.checkInAt) === h).length;
      return { hour: `${String(h).padStart(2, "0")}:00`, checkins: c, perDay: Math.round((c / nDays) * 10) / 10 };
    }).filter((r) => r.checkins > 0);
    const peak = [...rows].sort((a, b) => b.checkins - a.checkins)[0];
    return {
      ...this.head("peak-hours", p),
      columns: [{ key: "hour", label: "Hour (IST)", type: "text" }, { key: "checkins", label: "Check-ins", type: "int" }, { key: "perDay", label: "Average per day", type: "text" }],
      rows, totals: [{ label: "Busiest hour", value: peak ? peak.hour : "none", type: "text" }, { label: "Check-ins", value: v.length, type: "int" }],
    };
  }

  async retention(p: Period): Promise<Report> {
    const { start, end } = this.bounds(p);
    // Day the membership ended; the end date is a calendar date stored at UTC midnight.
    const ended = await this.prisma.subscription.findMany({
      where: { status: "expired", endDate: { gte: new Date(p.from + "T00:00:00Z"), lte: new Date(p.to + "T00:00:00Z") }, isComplimentary: false },
      include: { person: { select: { fullName: true, phone: true, member: { select: { memberCode: true } } } } }, orderBy: { endDate: "asc" },
    });
    void start; void end;
    const rows = [];
    for (const s of ended) {
      const next = await this.prisma.subscription.findFirst({
        where: { personId: s.personId, id: { not: s.id }, status: { notIn: ["cancelled", "pending"] }, startDate: { gt: addDays(s.endDate!, -30), lte: addDays(s.endDate!, 30) }, createdAt: { gte: s.createdAt } },
        select: { id: true },
      });
      rows.push({ member: s.person.fullName, code: s.person.member?.memberCode ?? null, phone: s.person.phone, package: s.packageName, endedOn: isoDate(s.endDate!), renewed: next ? "Yes" : "No" });
    }
    const yes = rows.filter((r) => r.renewed === "Yes").length;
    return {
      ...this.head("retention", p),
      columns: [{ key: "member", label: "Member", type: "text" }, { key: "code", label: "Member ID", type: "text" }, { key: "phone", label: "Phone", type: "text" }, { key: "package", label: "Package", type: "text" }, { key: "endedOn", label: "Ended on", type: "date" }, { key: "renewed", label: "Renewed within 30 days", type: "text" }],
      rows, totals: [{ label: "Memberships ended", value: rows.length, type: "int" }, { label: "Renewed", value: yes, type: "int" }, { label: "Renewal rate", value: pct(yes, rows.length), type: "pct" }],
    };
  }

  async trainers(p: Period): Promise<Report> {
    const { start, end } = this.bounds(p);
    const trainers = await this.prisma.person.findMany({ where: { staff: { is: { role: "trainer" } } }, select: { id: true, fullName: true, staff: { select: { active: true } } }, orderBy: { fullName: "asc" } });
    const subs = await this.prisma.subscription.findMany({
      where: { trainerId: { in: trainers.map((t) => t.id) }, status: { notIn: ["cancelled", "pending"] } },
      select: { trainerId: true, personId: true, status: true, sessionUses: { where: { voidedAt: null, usedOn: { gte: new Date(p.from + "T00:00:00Z"), lte: new Date(p.to + "T00:00:00Z") }, createdAt: { lt: end } }, select: { id: true } } },
    });
    void start;
    const rows = trainers.map((t) => {
      const mine = subs.filter((s) => s.trainerId === t.id);
      return { trainer: t.fullName + (t.staff?.active ? "" : " (inactive)"), clients: new Set(mine.filter((s) => s.status === "active" || s.status === "paused").map((s) => s.personId)).size, sessions: sum(mine.map((s) => s.sessionUses.length)) };
    });
    return {
      ...this.head("trainers", p),
      columns: [{ key: "trainer", label: "Trainer", type: "text" }, { key: "clients", label: "Current clients", type: "int" }, { key: "sessions", label: "PT sessions in period", type: "int" }],
      rows, totals: [{ label: "Current PT clients", value: sum(rows.map((r) => r.clients)), type: "int" }, { label: "PT sessions", value: sum(rows.map((r) => r.sessions)), type: "int" }],
    };
  }

  async rewards(p: Period): Promise<Report> {
    const { start, end } = this.bounds(p);
    const g = await this.prisma.rewardLedger.groupBy({ by: ["kind", "reasonCode"], where: { createdAt: { gte: start, lt: end } }, _sum: { amount: true }, _count: true });
    const rows = g.map((x) => ({ kind: x.kind === "xp" ? "XP" : "Coins", reason: x.reasonCode, entries: x._count, amount: x._sum.amount ?? 0 })).sort((a, b) => a.kind.localeCompare(b.kind) || a.reason.localeCompare(b.reason));
    const net = (k: string) => sum(rows.filter((r) => r.kind === k).map((r) => r.amount));
    return {
      ...this.head("rewards", p),
      columns: [{ key: "kind", label: "Type", type: "text" }, { key: "reason", label: "Reason", type: "text" }, { key: "entries", label: "Entries", type: "int" }, { key: "amount", label: "Amount", type: "int" }],
      rows, totals: [{ label: "Net XP", value: net("XP"), type: "int" }, { label: "Net coins", value: net("Coins"), type: "int" }],
    };
  }

  async merchandise(p: Period): Promise<Report> {
    const { start, end } = this.bounds(p);
    const orders = await this.prisma.merchOrder.findMany({
      where: { createdAt: { gte: start, lt: end }, status: { not: "cancelled" } }, orderBy: { number: "asc" },
      include: { lines: true, person: { select: { fullName: true, member: { select: { memberCode: true } } } }, payment: { select: { status: true } } },
    });
    const rows = orders.flatMap((o) => o.lines.map((l) => ({
      order: `M-${String(o.number).padStart(4, "0")}`, date: istDay(o.createdAt), kind: o.kind === "cash" ? "Cash sale" : "Coin redemption", member: o.person.fullName,
      item: l.name, qty: l.qty, money: o.kind === "cash" ? l.qty * l.unitPaise : 0, coins: l.qty * l.unitCoins, status: o.payment?.status === "voided" ? "VOID" : o.status,
    })));
    const live = rows.filter((r) => r.status !== "VOID");
    const low = await this.prisma.merchVariant.findMany({ where: { active: true, product: { active: true } }, select: { stock: true, lowStockAt: true } });
    return {
      ...this.head("merchandise", p),
      columns: [{ key: "order", label: "Order", type: "text" }, { key: "date", label: "Date", type: "date" }, { key: "kind", label: "Type", type: "text" }, { key: "member", label: "Member", type: "text" }, { key: "item", label: "Item", type: "text" },
        { key: "qty", label: "Qty", type: "int" }, { key: "money", label: "Amount", type: "money" }, { key: "coins", label: "Coins", type: "int" }, { key: "status", label: "Status", type: "text" }],
      rows, totals: [{ label: "Cash sales", value: sum(live.map((r) => r.money)), type: "money" }, { label: "Coins redeemed", value: sum(live.map((r) => r.coins)), type: "int" }, { label: "Units", value: sum(live.map((r) => r.qty)), type: "int" }, { label: "Low-stock variants now", value: low.filter((v) => v.stock <= v.lowStockAt).length, type: "int" }],
    };
  }
}
