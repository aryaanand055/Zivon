"use client";
import { useEffect, useState } from "react";
import { api, money, rupeesToPaise } from "./api";
import { fmtDate } from "./member";

export interface Pkg { id: string; name: string; pricePaise: number; requiresTrainer: boolean; durationDays: number | null; sessionCount: number | null; status?: string; code?: string | null }
const METHODS = [["cash", "Cash"], ["upi", "UPI"], ["card", "Card"], ["bank", "Bank"]] as const;
export const todayStr = () => new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
const addDaysStr = (d: string, n: number) => new Date(new Date(d + "T00:00:00Z").getTime() + n * 86_400_000).toISOString().slice(0, 10);
const durText = (days: number | null) => days == null ? "No end date" : days % 365 === 0 ? `${days / 365} year${days === 365 ? "" : "s"}` : days % 30 === 0 ? `${days / 30} month${days === 30 ? "" : "s"}` : `${days} days`;

const blank = { packageId: "", trainerId: "", startDate: "", discount: "", paid: "", paidTouched: false, paidDate: "", method: "cash", remarks: "" };

/**
 * One workflow for selling a membership, used wherever staff add one (member profile, register client).
 * 1. choose the membership, 2. see its price and terms, 3. start date, discount, amount paid and paid date, 4. optional remarks.
 */
export function useMembershipForm(personId?: string) {
  const [s, setS] = useState(blank);
  const [pkgs, setPkgs] = useState<Pkg[]>([]);
  const [trainers, setTrainers] = useState<{ id: string; fullName: string }[]>([]);
  const [check, setCheck] = useState<{ errors: string[]; warnings: string[] }>({ errors: [], warnings: [] });
  useEffect(() => {
    api<Pkg[]>("/packages").then((x) => setPkgs(x.filter((y) => y.status === "active"))).catch(() => {});
    api<{ id: string; fullName: string }[]>("/people/trainers").then(setTrainers).catch(() => {});
  }, []);
  useEffect(() => {
    if (!personId || !s.packageId) return setCheck({ errors: [], warnings: [] });
    api<{ errors: string[]; warnings: string[] }>(`/subscriptions/check?personId=${personId}&packageId=${s.packageId}${s.startDate ? `&startDate=${s.startDate}` : ""}`).then(setCheck).catch(() => {});
  }, [personId, s.packageId, s.startDate]);

  const pkg = pkgs.find((x) => x.id === s.packageId);
  const price = pkg?.pricePaise ?? 0;
  const discPaise = s.discount.trim() === "" ? 0 : rupeesToPaise(s.discount);
  const discBad = isNaN(discPaise) || discPaise < 0 ? "Enter an amount" : discPaise > price ? `More than the price (${money(price)})` : "";
  const final = Math.max(0, price - (discBad ? 0 : discPaise));
  const paidStr = s.paidTouched ? s.paid : String(final / 100);
  const paidPaise = paidStr.trim() === "" ? 0 : rupeesToPaise(paidStr);
  const paidBad = isNaN(paidPaise) || paidPaise < 0 ? "Enter an amount" : paidPaise > final ? `More than the amount to pay (${money(final)})` : "";
  const paidDate = s.paidDate || todayStr();
  const start = s.startDate || todayStr();
  const dateBad = paidDate > todayStr() ? "A payment can't be dated in the future" : "";
  const trainerMissing = !!pkg?.requiresTrainer && !s.trainerId;
  const valid = !!pkg && !discBad && !paidBad && !dateBad && !trainerMissing && check.errors.length === 0;
  const set = (patch: Partial<typeof blank>) => setS((p) => ({ ...p, ...patch }));

  /** Creates the membership, then records the payment. Throws only if the membership itself could not be created. */
  async function submit(pid: string): Promise<{ subscriptionId: string; paymentId: string | null; paymentFailed: boolean; packageName: string; paidPaise: number }> {
    const sub = await api<{ id: string }>("/subscriptions", "POST", {
      personId: pid, packageId: s.packageId, trainerId: s.trainerId || undefined, startDate: s.startDate || undefined,
      discount: discPaise > 0 ? { type: "fixed", value: discPaise } : undefined, remarks: s.remarks.trim() || undefined });
    let paymentId: string | null = null, paymentFailed = false;
    if (final > 0 && paidPaise > 0) {
      try {
        const pay = await api<{ payment: { id: string } }>("/payments", "POST", { subscriptionId: sub.id, amountPaise: paidPaise, method: s.method,
          receivedAt: s.paidDate && s.paidDate !== todayStr() ? new Date(`${s.paidDate}T12:00:00+05:30`).toISOString() : undefined });
        paymentId = pay.payment.id;
      } catch (e) { paymentFailed = true; }
    }
    return { subscriptionId: sub.id, paymentId, paymentFailed, packageName: pkg?.name ?? "", paidPaise: final > 0 ? paidPaise : 0 };
  }
  const reset = () => setS(blank);

  const fields = (
    <div className="mf">
      <div className="mf-step"><span className="mf-n">1</span>
        <div className="mf-body"><label htmlFor="mf-pkg">Membership</label>
          <select id="mf-pkg" value={s.packageId} onChange={(e) => set({ packageId: e.target.value, trainerId: "", discount: "", paid: "", paidTouched: false })}>
            <option value="">Choose a membership…</option>
            {pkgs.map((p) => <option key={p.id} value={p.id}>{p.code ? `${p.code} · ` : ""}{p.name} · ₹{(p.pricePaise / 100).toLocaleString("en-IN")}</option>)}</select></div></div>

      {pkg && (<>
        <div className="mf-step"><span className="mf-n">2</span>
          <div className="mf-body"><dl className="mf-card">
            <div><dt>Price</dt><dd className="num">{money(price)}<small> incl. GST</small></dd></div>
            <div><dt>Duration</dt><dd>{durText(pkg.durationDays)}</dd></div>
            {pkg.sessionCount != null && <div><dt>Sessions</dt><dd>{pkg.sessionCount}</dd></div>}
            {pkg.requiresTrainer && <div><dt>Trainer</dt><dd>Required</dd></div>}
            <div><dt>Runs</dt><dd>{fmtDate(start)}{pkg.durationDays ? ` to ${fmtDate(addDaysStr(start, pkg.durationDays - 1))}` : ""}</dd></div>
          </dl></div></div>

        <div className="mf-step"><span className="mf-n">3</span>
          <div className="mf-body">
            <div className="mf-row">
              <div><label htmlFor="mf-start">Start date</label><input id="mf-start" type="date" value={s.startDate || todayStr()} onChange={(e) => set({ startDate: e.target.value })} /></div>
              <div><label htmlFor="mf-disc">Discount (₹ off)</label><input id="mf-disc" type="number" min="0" step="1" placeholder="0" value={s.discount} onChange={(e) => set({ discount: e.target.value })} />{discBad && <small className="err">{discBad}</small>}</div>
            </div>
            {pkg.requiresTrainer && <div className="mf-row"><div><label htmlFor="mf-tr">Trainer</label><select id="mf-tr" value={s.trainerId} onChange={(e) => set({ trainerId: e.target.value })}><option value="">Choose…</option>
              {trainers.map((t) => <option key={t.id} value={t.id}>{t.fullName}</option>)}</select></div></div>}
            {final === 0 ? <p className="mf-note">Nothing to pay. This membership is free after the discount.</p> : (<>
              <div className="mf-row">
                <div><label htmlFor="mf-paid">Amount paid (₹)</label><input id="mf-paid" type="number" min="0" step="0.01" value={paidStr} onChange={(e) => set({ paid: e.target.value, paidTouched: true })} />
                  {paidBad ? <small className="err">{paidBad}</small> : s.paidTouched && paidPaise >= 1000000 ? <small className="hint">Reads as {money(paidPaise)}. Check the digits.</small> : null}</div>
                <div><label htmlFor="mf-pd">Paid on</label><input id="mf-pd" type="date" max={todayStr()} value={paidDate} onChange={(e) => set({ paidDate: e.target.value })} />{dateBad && <small className="err">{dateBad}</small>}</div>
              </div>
              {paidPaise > 0 && <div className="mf-row"><div><label>Paid by</label><div className="seg" role="radiogroup" aria-label="Payment mode">{METHODS.map(([v, l]) => (
                <button key={v} type="button" role="radio" aria-checked={s.method === v} className={s.method === v ? "on" : ""} onClick={() => set({ method: v })}>{l}</button>))}</div></div></div>}
            </>)}
            <p className="mf-sum">{discPaise > 0 && !discBad ? <>{money(price)} − {money(discPaise)} = <strong>{money(final)}</strong>. </> : <>To pay <strong>{money(final)}</strong>. </>}
              {final > 0 && !paidBad && (paidPaise >= final ? "Paid in full." : <><strong>{money(final - paidPaise)}</strong> will stay due. {paidPaise * 2 < final ? "It activates once at least half is paid." : ""}</>)}</p>
            {check.errors.map((m) => <p key={m} className="err">{m}</p>)}{check.warnings.map((m) => <p key={m} className="mute">{m}</p>)}
          </div></div>

        <div className="mf-step"><span className="mf-n">4</span>
          <div className="mf-body"><label htmlFor="mf-rem">Remarks <span className="mute">optional</span></label>
            <input id="mf-rem" maxLength={300} value={s.remarks} placeholder="Anything worth noting about this sale" onChange={(e) => set({ remarks: e.target.value })} /></div></div>
      </>)}
    </div>
  );
  return { fields, valid, submit, reset, pkg, final, paidPaise, chosen: !!pkg };
}
