export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string) { super(message); }
}

async function raw(path: string, init: RequestInit) {
  return fetch("/api" + path, { ...init, credentials: "same-origin", headers: { "Content-Type": "application/json", ...init.headers } });
}

/** JSON call. A 401 with an expired access token silently refreshes once, then retries. */
export async function api<T = any>(path: string, method = "GET", body?: unknown): Promise<T> {
  const init: RequestInit = { method, body: body === undefined ? undefined : JSON.stringify(body) };
  let res = await raw(path, init);
  if (res.status === 401 && !path.startsWith("/auth/")) {
    const r = await raw("/auth/refresh", { method: "POST" });
    if (r.ok) res = await raw(path, init);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data.code ?? "ERROR", data.message ?? "Something went wrong");
  return data as T;
}

export interface SessionUser { id: string; fullName: string; role: "ADMIN" | "TRAINER" | "MEMBER"; mustChangePassword: boolean; memberCode?: string | null }
export const me = () => api<SessionUser>("/auth/me");
export const home = (u: SessionUser) => (u.role === "MEMBER" ? "/member" : "/staff");
export const rupees = (paise: number) => "₹" + (paise / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 });

export const money = (paise: number) => rupees(paise);
export const rupeesToPaise = (s: string) => Math.round(Number(s) * 100);
export const errText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong");

export const timeOf = (iso: string) => new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
export const FLAG_TEXT: Record<string, string> = { off_hours: "Outside opening hours", holiday: "Studio holiday", no_membership: "No active membership", suspended: "Suspended account", archived: "Archived account" };
