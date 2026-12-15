"use client";
import { useCallback, useEffect, useState } from "react";
import { api, errText } from "../../../lib/api";
import { fmtDay, RewardsSummary, TYPE_LABEL, TYPE_ORDER } from "../../../lib/member";

interface StoreItem { id: string; type: string; name: string; description: string | null; coinPrice: number; minLevel: number | null; owned: boolean; soldOut: boolean; stockLeft: number | null; lockedBy: string | null; tooExpensive: boolean; canBuy: boolean }

export default function Rewards() {
  const [r, setR] = useState<RewardsSummary | null>(null);
  const [store, setStore] = useState<{ coins: number; items: StoreItem[] } | null>(null);
  const [tab, setTab] = useState<"store" | "history">("store");
  const [confirm, setConfirm] = useState<StoreItem | null>(null);
  const [msg, setMsg] = useState(""); const [err, setErr] = useState("");
  const load = useCallback(() => Promise.all([api("/me/rewards"), api("/me/store")]).then(([a, b]) => { setR(a); setStore(b); }).catch((e) => setErr(errText(e))), []);
  useEffect(() => { load(); }, [load]);
  const buy = async (it: StoreItem) => {
    setErr(""); setMsg(""); setConfirm(null);
    try { await api(`/me/store/${it.id}/buy`, "POST"); setMsg(`${it.name} is in your wardrobe now.`); await load(); } catch (e) { setErr(errText(e)); await load(); }
  };
  if (!r || !store) return err ? <p className="err">{err}</p> : <p className="mute">Loading…</p>;
  const pct = Math.min(100, Math.round((r.xpIntoLevel / r.xpForNextLevel) * 100));
  const s = r.streak;
  return (<>
    <div className="page-head"><h1>Rewards</h1></div>
    <div className="m-rank">
      <div><b>{r.level}</b><span>level</span></div>
      <div className="grow"><div className="bar"><i style={{ width: pct + "%" }} /></div><span>{r.xpIntoLevel} of {r.xpForNextLevel} XP to level {r.level + 1}</span></div>
      <div><b>{r.coins}</b><span>coins</span></div>
    </div>
    <div className="card edge-court">
      <h2>This week</h2>
      <div className="m-week" aria-label={`${s.weekVisits} of ${s.target} visits this week`}>
        {Array.from({ length: s.target }).map((_, i) => <i key={i} className={i < s.weekVisits ? "on" : ""} />)}
      </div>
      <p>{s.weekVisits} of {s.target} visits. You have {s.freezesLeft} of {s.freezesPerWeek} freezes left this week, so a busy week doesn't end your streak. Streak: <strong>{s.current} {s.current === 1 ? "week" : "weeks"}</strong> (best {s.longest}).</p>
    </div>
    {msg && <p className="ok">{msg}</p>}{err && <p className="err">{err}</p>}
    <div className="tabs" role="tablist">
      <button role="tab" aria-selected={tab === "store"} onClick={() => setTab("store")}>Digital store</button>
      <button role="tab" aria-selected={tab === "history"} onClick={() => setTab("history")}>Activity</button>
    </div>
    {tab === "history" ? (
      <div className="card">
        {r.recent.length === 0 ? <p className="empty">Nothing yet. Every visit earns XP and coins.</p> : (
          <ul className="m-list">{r.recent.map((l) => (<li key={l.id} style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
            <span>{l.reason}<div className="mute">{fmtDay(l.at)}</div></span><span className="num t" style={{ color: l.amount < 0 ? "var(--bad)" : "var(--turf)" }}>{l.amount > 0 ? "+" : ""}{l.amount} {l.kind === "xp" ? "XP" : "coins"}</span></li>))}</ul>)}
      </div>
    ) : (<>
      <p className="mute">Coins never expire. Want something real? <a href="/member/merch">Redeem merchandise</a> · <a href="/member/orders">My orders</a></p>
      {TYPE_ORDER.filter((t) => store.items.some((i) => i.type === t)).map((t) => (
        <div className="card" key={t}>
          <h2>{TYPE_LABEL[t]}</h2>
          <ul className="m-list">
            {store.items.filter((i) => i.type === t).map((i) => (
              <li key={i.id} className="m-item">
                <div><div className="t">{i.name}</div>
                  {i.description && <div className="mute">{i.description}</div>}
                  <div className="mute">{i.owned ? "In your wardrobe" : i.soldOut ? "Sold out" : i.lockedBy ?? (i.stockLeft != null ? `${i.stockLeft} left` : "")}</div></div>
                <div style={{ textAlign: "right" }}>
                  <div className="num t">{i.coinPrice === 0 ? "Free" : `${i.coinPrice} coins`}</div>
                  <button className="small" disabled={!i.canBuy} onClick={() => setConfirm(i)} title={i.tooExpensive ? "Not enough coins yet" : undefined}>{i.owned ? "Owned" : i.coinPrice === 0 ? "Claim" : "Buy"}</button>
                </div>
              </li>))}
          </ul>
        </div>))}
    </>)}
    {confirm && (
      <div className="m-modal" role="dialog" aria-modal="true" aria-label={`Buy ${confirm.name}`}>
        <div className="card">
          <h2>{confirm.coinPrice === 0 ? "Claim" : "Buy"} {confirm.name}?</h2>
          <p>{confirm.coinPrice === 0 ? "It's yours to keep." : `${confirm.coinPrice} coins will be spent. You'll have ${store.coins - confirm.coinPrice} left.`} Items stay in your wardrobe for good.</p>
          <div style={{ display: "flex", gap: 8 }}><button onClick={() => buy(confirm)}>{confirm.coinPrice === 0 ? "Claim" : "Buy"}</button><button className="ghost" onClick={() => setConfirm(null)}>Not now</button></div>
        </div>
      </div>)}
  </>);
}
