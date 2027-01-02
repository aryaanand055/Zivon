"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api, errText, rupees } from "../../../lib/api";

interface Variant { id: string; label: string; pricePaise: number; inStock: boolean; lowStock: boolean }
interface Product { id: string; name: string; description: string | null; variants: Variant[] }

export default function Merch() {
  const [d, setD] = useState<{ products: Product[] } | null>(null);
  const [pick, setPick] = useState<Record<string, string>>({});
  const [err, setErr] = useState("");
  useEffect(() => { api("/me/merch").then(setD).catch((e) => setErr(errText(e))); }, []);
  if (!d) return err ? <p className="err">{err}</p> : <p className="mute">Loading…</p>;
  return (<>
    <div className="page-head"><h1>Merchandise</h1><span className="mute"><Link href="/member/orders">My orders</Link></span></div>
    <p className="mute">Studio gear is bought at the front desk. Prices include GST.</p>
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
              <div><div className="num t">{rupees(v.pricePaise)}</div><div className="mute">{v.inStock ? "Available at the desk" : "Out of stock"}</div></div>
            </div>
            {v.lowStock && <div className="mute" style={{ color: "var(--whistle-ink)" }}>Only a few left</div>}
          </article>);
      })}
    </div>
  </>);
}
