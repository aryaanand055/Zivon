export const fmtDate = (iso: string) => new Date(iso.length === 10 ? iso + "T00:00:00" : iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
export const fmtDay = (iso: string) => new Date(iso.length === 10 ? iso + "T00:00:00" : iso).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
export const fmtMonth = (ym: string) => new Date(ym + "-01T00:00:00").toLocaleDateString("en-IN", { month: "long", year: "numeric" });
export const shiftMonth = (ym: string, by: number) => { const d = new Date(ym + "-01T00:00:00"); d.setMonth(d.getMonth() + by); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; };
export const mins = (m: number | null) => (m == null ? "" : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`);

export interface Membership {
  id: string; name: string; status: string; startDate: string; endDate: string | null; daysLeft: number | null;
  sessionsTotal: number | null; sessionsUsed: number | null; sessionsLeft: number | null; trainer: string | null;
  pricePaise: number; paidPaise: number; balanceDuePaise: number; complimentary: boolean;
  payments: { id: string; amountPaise: number; method: string; receivedAt: string; status: string; refundedPaise: number; invoiceNumber: string | null }[];
}
export const STATUS_TEXT: Record<string, string> = {
  active: "Active", pending: "Waiting for payment", scheduled: "Starts soon", paused: "Paused", expired: "Ended", exhausted: "All sessions used", cancelled: "Cancelled",
};
