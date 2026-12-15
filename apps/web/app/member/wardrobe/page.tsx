"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { CharacterPreview } from "../../../components/character-preview";
import { api, errText } from "../../../lib/api";
import { CatalogItem, CharacterData, TYPE_LABEL, TYPE_ORDER } from "../../../lib/member";

export default function Wardrobe() {
  const [c, setC] = useState<CharacterData | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => { api<CharacterData>("/me/character").then(setC).catch((e) => setErr(errText(e))); }, []);
  if (!c) return err ? <p className="err">{err}</p> : <p className="mute">Loading…</p>;
  const act = async (body: object) => { setErr(""); try { setC(await api("/me/character/equip", "PUT", body)); } catch (e) { setErr(errText(e)); } };
  const eq = c.equipped, accs = eq.accessories ?? [];
  const isOn = (i: CatalogItem) => i.type === "accessory" ? accs.includes(i.id) : i.type === "animation" ? (i.payload.entrance ? c.entrance === i.payload.entrance : c.exit === i.payload.exit)
    : (eq as Record<string, unknown>)[i.type] === i.id;
  const toggle = (i: CatalogItem) => {
    const on = isOn(i);
    if (i.type === "accessory") return act({ slot: "accessory", itemIds: on ? accs.filter((x) => x !== i.id) : [...accs, i.id] });
    if (i.type === "animation") return on ? undefined : act({ slot: i.payload.entrance ? "entrance" : "exit", itemId: i.id });
    return act({ slot: i.type, itemId: on ? null : i.id });
  };
  return (<>
    <div className="page-head"><h1>Wardrobe</h1><Link href="/member/rewards">Get more in the store</Link></div>
    {err && <p className="err">{err}</p>}
    <div className="m-split">
      <div className="m-stage m-sticky"><CharacterPreview look={c.look} height={340} /></div>
      <div>
        {TYPE_ORDER.filter((t) => c.owned.some((o) => o.type === t) || c.locked.some((o) => o.type === t)).map((t) => (
          <div className="card" key={t}>
            <h2>{TYPE_LABEL[t]}</h2>
            <ul className="m-list">
              {c.owned.filter((o) => o.type === t).map((i) => (
                <li key={i.id} className="m-item"><span className="t">{i.name}</span>
                  <button className={isOn(i) ? "small" : "ghost small"} aria-pressed={isOn(i)} onClick={() => toggle(i)}>{isOn(i) ? (i.type === "animation" ? "In use" : "Remove") : i.type === "animation" ? "Use" : "Wear"}</button></li>))}
              {c.locked.filter((o) => o.type === t).map((i) => (
                <li key={i.id} className="m-item" style={{ opacity: .7 }}><div><span className="t">{i.name}</span><div className="mute">{i.soldOut ? "Sold out" : i.lockedBy ?? (i.coinPrice ? `${i.coinPrice} coins in the store` : "Free in the store")}</div></div><span className="pill off">Locked</span></li>))}
            </ul>
          </div>))}
        <p className="mute">Accessories: up to 3 at a time.</p>
      </div>
    </div>
  </>);
}
