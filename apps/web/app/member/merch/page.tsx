"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api, errText, rupees } from "../../../lib/api";

interface Variant { id: string; label: string; pricePaise: number; coinPrice: number | null; inStock: boolean; lowStock: boolean; canRedeem: boolean; tooExpensive: boolean }
interface Product { id: string; name: string; description: string | null; variants: Variant[] }

export default function Merch() {
  const [d, setD] = useState<{ coins: number; products: Product[] } | null>(null);
  const [pick, setPick] = useState<Record<string, string>>({});
  const [confirm, setConfirm] = useState<{ p: Product; v: Variant } | null>(null);
  const [msg, setMsg] = useState(""); const [err, setErr] = useState("");
  const load = useCallback(() => api("/me/merch").then(setD).catch((e) => setErr(errText(e))), []);
  useEffect(() => { load(); }, [load]);
  const redeem = async () => {
    if (!confirm) return; const { p, v } = confirm; setConfirm(null); setErr(""); setMsg("");
    try { await api(`/me/merch/${v.id}/redeem`, "POST"); setMsg(`Order placed for ${p.name} (${v.label}). We'll tell you when it's ready at the front desk.`); } catch (e) { setErr(errText(e)); }
    load();
  };
  if (!d) return err ? <p className="err">{err}</p> : <p className="mute">Loading…</p>;
  return (<>
    <div className="page-head"><h1>Merchandise</h1><span className="mute"><strong className="num">{d.coins}</strong> coins · <Link href="/member/orders">My orders</Link></span></div>
    <p className="mute">Redeem coins for studio gear, then collect it at the front desk. Prices include GST if you'd rather buy it with cash at the desk.</p>
    {msg && <p className="ok">{msg}</p>}{err && <p className="err">{err}</p>}
    {d.products.length === 0 && <p className="empty">Nothing on the shelf yet.</p>}
    <div className="merch-grid">
      {d.products.map((p) => {
        const v = p.variants.find((x) => x.id === pick[p.id]) ?? p.variants.find((x) => x.inStock) ?? p.variants[0];
        return (
          <article className="card merch-card" key={p.id}>
            <div className="merch-art" aria-hidden="true"><span>{p.name.slice(0, 1)}</span></div>
            <h2>{p.name}</h2>
            {p.description && <p className="mute">{p.description}</p>}
            <div className="merch-sizes" role="radiogroup" aria-label={`${p.name} options`}>
              {p.variants.map((x) => (
                <button key={x.id} role="radio" aria-checked={x.id === v.id} className="chip" disabled={!x.inStock} onClick={() => setPick({ ...pick, [p.id]: x.id })}>{x.label}</button>))}
            </div>
            <div className="merch-price">
              <div><div className="num t">{v.coinPrice != null ? `${v.coinPrice} coins` : "Desk purchase only"}</div><div className="mute">{rupees(v.pricePaise)} in cash</div></div>
              {v.coinPrice != null && <button disabled={!v.canRedeem} onClick={() => setConfirm({ p, v })} title={!v.inStock ? "Out of stock" : v.tooExpensive ? "Not enough coins yet" : undefined}>{!v.inStock ? "Out of stock" : "Redeem"}</button>}
            </div>
            {v.lowStock && <div className="mute" style={{ color: "var(--whistle-ink)" }}>Only a few left</div>}
          </article>);
      })}
    </div>
    {confirm && (
      <div className="m-modal" role="dialog" aria-modal="true" aria-label={`Redeem ${confirm.p.name}`}>
        <div className="card">
          <h2>Redeem {confirm.p.name} ({confirm.v.label})?</h2>
          <p>{confirm.v.coinPrice} coins will be spent and the item is held for you. You'll have {d.coins - (confirm.v.coinPrice ?? 0)} coins left. If you change your mind before collecting, the front desk can cancel it and your coins come back.</p>
          <div style={{ display: "flex", gap: 8 }}><button onClick={redeem}>Redeem</button><button className="ghost" onClick={() => setConfirm(null)}>Not now</button></div>
        </div>
      </div>)}
  </>);
}
