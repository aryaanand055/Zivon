"use client";
import { useEffect, useState } from "react";
import { ACCESSORIES, BOTTOMS, DRESSES, EFFECTS, ENTRANCES, EXITS, PALETTE, SHOES, TOPS } from "@zivon/shared";
import { api, errText } from "../../../lib/api";
import { hex, TYPE_LABEL, TYPE_ORDER } from "../../../lib/member";

interface Item { id: string; type: string; name: string; description: string | null; payload: Record<string, any>; coinPrice: number; minLevel: number | null; stockLimit: number | null; sold: number; gating: { type: string; value: number } | null; isDefault: boolean; active: boolean }
const blank = { type: "title", name: "", description: "", coinPrice: "100", minLevel: "", stockLimit: "", gateType: "", gateValue: "", payload: { text: "" } as Record<string, any> };
const nice = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function Colour({ value, onChange }: { value: number | undefined; onChange: (n: number) => void }) {
  return (<select value={value ?? ""} onChange={(e) => onChange(+e.target.value)}>{value === undefined && <option value="">Choose</option>}{PALETTE.map((c) => <option key={c} value={c} style={{ background: hex(c) }}>{hex(c)}</option>)}</select>);
}

export default function StoreAdmin() {
  const [items, setItems] = useState<Item[]>([]);
  const [f, setF] = useState(blank);
  const [editing, setEditing] = useState<string | null>(null);
  const [msg, setMsg] = useState(""); const [err, setErr] = useState("");
  const load = () => api("/catalog").then(setItems).catch((e) => setErr(errText(e)));
  useEffect(() => { load(); }, []);
  const P = f.payload; const setP = (k: string, v: unknown) => setF({ ...f, payload: { ...P, [k]: v } });
  const setType = (type: string) => setF({ ...f, type, payload: type === "title" || type === "badge" ? { text: "" } : type === "effect" ? { effect: EFFECTS[0] } : type === "shoes" ? { shoes: SHOES[0], shoeColor: PALETTE[18] }
    : type === "accessory" ? { accessory: ACCESSORIES[0], accColor: PALETTE[17] } : type === "animation" ? { entrance: ENTRANCES[0] } : { top: TOPS[0], topColor: PALETTE[10], bottom: BOTTOMS[0], bottomColor: PALETTE[1] } });
  const body = () => ({
    type: f.type, name: f.name.trim(), description: f.description.trim() || null, payload: P, coinPrice: +f.coinPrice,
    minLevel: f.minLevel ? +f.minLevel : null, stockLimit: f.stockLimit ? +f.stockLimit : null, gating: f.gateType && f.gateValue ? { type: f.gateType, value: +f.gateValue } : null,
  });
  const save = async () => {
    setErr(""); setMsg("");
    try {
      if (editing) await api(`/catalog/${editing}`, "PATCH", body()); else await api("/catalog", "POST", body());
      setMsg(editing ? "Item saved" : "Item added"); setF(blank); setEditing(null); load();
    } catch (e) { setErr(errText(e)); }
  };
  const edit = (i: Item) => { setEditing(i.id); setF({ type: i.type, name: i.name, description: i.description ?? "", coinPrice: String(i.coinPrice), minLevel: i.minLevel ? String(i.minLevel) : "", stockLimit: i.stockLimit ? String(i.stockLimit) : "", gateType: i.gating?.type ?? "", gateValue: i.gating ? String(i.gating.value) : "", payload: i.payload }); window.scrollTo({ top: 0, behavior: "smooth" }); };
  const toggle = async (i: Item) => { try { await api(`/catalog/${i.id}`, "PATCH", { active: !i.active }); load(); } catch (e) { setErr(errText(e)); } };
  return (<>
    <div className="page-head"><h1>Digital store</h1></div>
    {err && <p className="err">{err}</p>}{msg && <p className="ok">{msg}</p>}
    <div className="card">
      <h2>{editing ? "Edit item" : "New item"}</h2>
      <div className="row">
        <div><label htmlFor="it">Kind</label><select id="it" value={f.type} disabled={!!editing} onChange={(e) => setType(e.target.value)}>{TYPE_ORDER.map((t) => <option key={t} value={t}>{TYPE_LABEL[t]}</option>)}</select></div>
        <div><label htmlFor="in">Name</label><input id="in" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
        <div><label htmlFor="ip">Price in coins (0 = free, earned by conditions)</label><input id="ip" type="number" min={0} value={f.coinPrice} onChange={(e) => setF({ ...f, coinPrice: e.target.value })} /></div>
        <div><label htmlFor="il">Minimum level (optional)</label><input id="il" type="number" min={1} value={f.minLevel} onChange={(e) => setF({ ...f, minLevel: e.target.value })} /></div>
        <div><label htmlFor="is">Limited stock (optional)</label><input id="is" type="number" min={1} value={f.stockLimit} onChange={(e) => setF({ ...f, stockLimit: e.target.value })} /></div>
        <div><label htmlFor="id">Description (optional)</label><input id="id" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></div>
        <div><label htmlFor="gt">Condition (optional)</label><select id="gt" value={f.gateType} onChange={(e) => setF({ ...f, gateType: e.target.value })}><option value="">None</option><option value="visits">Total visits</option><option value="streak_weeks">Best streak, in weeks</option><option value="level">Level</option></select></div>
        <div><label htmlFor="gv">Condition number</label><input id="gv" type="number" min={1} value={f.gateValue} disabled={!f.gateType} onChange={(e) => setF({ ...f, gateValue: e.target.value })} /></div>
      </div>
      <h3 style={{ marginTop: 18 }}>What it gives</h3>
      <div className="row">
        {(f.type === "title" || f.type === "badge") && <div><label>Text shown on the character</label><input value={P.text ?? ""} maxLength={24} onChange={(e) => setP("text", e.target.value)} /></div>}
        {f.type === "effect" && <div><label>Effect</label><select value={P.effect} onChange={(e) => setP("effect", e.target.value)}>{EFFECTS.map((x) => <option key={x}>{x}</option>)}</select></div>}
        {f.type === "shoes" && <><div><label>Style</label><select value={P.shoes} onChange={(e) => setP("shoes", e.target.value)}>{SHOES.map((x) => <option key={x} value={x}>{nice(x)}</option>)}</select></div><div><label>Colour</label><Colour value={P.shoeColor} onChange={(n) => setP("shoeColor", n)} /></div></>}
        {f.type === "accessory" && <><div><label>Accessory</label><select value={P.accessory} onChange={(e) => setP("accessory", e.target.value)}>{ACCESSORIES.map((x) => <option key={x} value={x}>{nice(x)}</option>)}</select></div><div><label>Colour</label><Colour value={P.accColor} onChange={(n) => setP("accColor", n)} /></div></>}
        {f.type === "animation" && <><div><label>Plays</label><select value={P.entrance !== undefined ? "entrance" : "exit"} onChange={(e) => setF({ ...f, payload: e.target.value === "entrance" ? { entrance: ENTRANCES[0] } : { exit: EXITS[0] } })}><option value="entrance">When arriving</option><option value="exit">When leaving</option></select></div>
          <div><label>Animation</label><select value={P.entrance ?? P.exit} onChange={(e) => setF({ ...f, payload: P.entrance !== undefined ? { entrance: e.target.value } : { exit: e.target.value } })}>{(P.entrance !== undefined ? ENTRANCES : EXITS).map((x) => <option key={x} value={x}>{nice(x)}</option>)}</select></div></>}
        {f.type === "outfit" && <>
          <div><label>Top</label><select value={P.top} onChange={(e) => setP("top", e.target.value)}>{TOPS.map((x) => <option key={x} value={x}>{nice(x)}</option>)}</select></div><div><label>Top colour</label><Colour value={P.topColor} onChange={(n) => setP("topColor", n)} /></div>
          <div><label>Bottom</label><select value={P.bottom} onChange={(e) => setP("bottom", e.target.value)}>{BOTTOMS.map((x) => <option key={x} value={x}>{nice(x)}</option>)}</select></div><div><label>Bottom colour</label><Colour value={P.bottomColor} onChange={(n) => setP("bottomColor", n)} /></div>
          <div><label>Dress style (replaces top and bottom)</label><select value={P.dress ?? "none"} onChange={(e) => setP("dress", e.target.value)}>{DRESSES.map((x) => <option key={x} value={x}>{nice(x)}</option>)}</select></div></>}
      </div>
      <p style={{ display: "flex", gap: 8 }}><button onClick={save} disabled={f.name.trim().length < 2}>{editing ? "Save item" : "Add item"}</button>{editing && <button className="ghost" onClick={() => { setEditing(null); setF(blank); }}>Cancel</button>}</p>
    </div>
    {TYPE_ORDER.filter((t) => items.some((i) => i.type === t)).map((t) => (
      <div className="card" key={t}>
        <h2>{TYPE_LABEL[t]}</h2>
        <table><thead><tr><th>Name</th><th>Price</th><th>Rules</th><th>Sold</th><th /></tr></thead><tbody>
          {items.filter((i) => i.type === t).map((i) => (<tr key={i.id} style={{ opacity: i.active ? 1 : 0.55 }}>
            <td><strong>{i.name}</strong>{i.isDefault && <> <span className="pill off">Everyone has it</span></>}{!i.active && <> <span className="pill off">Off</span></>}</td>
            <td className="num">{i.coinPrice === 0 ? "Free" : i.coinPrice}</td>
            <td>{[i.minLevel && `Level ${i.minLevel}`, i.gating && `${i.gating.value} ${i.gating.type === "visits" ? "visits" : i.gating.type === "level" ? "level" : "week streak"}`, i.stockLimit && `${i.stockLimit} in total`].filter(Boolean).join(" · ") || "None"}</td>
            <td className="num">{i.sold}{i.stockLimit ? ` of ${i.stockLimit}` : ""}</td>
            <td style={{ whiteSpace: "nowrap" }}><button className="ghost small" onClick={() => edit(i)}>Edit</button> <button className="ghost small" onClick={() => toggle(i)}>{i.active ? "Turn off" : "Turn on"}</button></td></tr>))}</tbody></table>
      </div>))}
  </>);
}
