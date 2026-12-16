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

export const hex = (n: number) => "#" + n.toString(16).padStart(6, "0");
export const TYPE_LABEL: Record<string, string> = { outfit: "Outfits", shoes: "Shoes", accessory: "Accessories", animation: "Entrances and departures", effect: "Effects", title: "Titles", badge: "Badges" };
export const TYPE_ORDER = ["outfit", "shoes", "accessory", "animation", "effect", "title", "badge"];
export interface CatalogItem { id: string; type: string; name: string; description: string | null; payload: Record<string, any>; coinPrice: number }
export interface LockedItem extends CatalogItem { lockedBy: string | null; soldOut: boolean }
export interface CharacterData {
  appearance: { skin: number; build: string; hair: string; hairColor: number; face: string; mustache?: string; beard?: string; beardColor?: number };
  equipped: { outfit?: string | null; shoes?: string | null; effect?: string | null; title?: string | null; badge?: string | null; accessories?: string[] };
  entrance: string; exit: string; level: number; owned: CatalogItem[]; locked: LockedItem[]; look: Record<string, unknown>;
}
export interface RewardsSummary {
  xp: number; level: number; xpIntoLevel: number; xpForNextLevel: number; coins: number; visitTotal: number;
  streak: { current: number; longest: number; weekVisits: number; target: number; freezesLeft: number; freezesPerWeek: number };
  recent: { id: string; kind: "xp" | "coin"; amount: number; reason: string; at: string }[];
}
