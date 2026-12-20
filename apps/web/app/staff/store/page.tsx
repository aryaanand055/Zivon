"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { buildLook, ACCESSORIES, BOTTOMS, DRESSES, EFFECTS, ENTRANCES, EXITS, PALETTE, SHOES, TOPS } from "@zivon/shared";
import { api, errText } from "../../../lib/api";
import { hex, TYPE_LABEL, TYPE_ORDER } from "../../../lib/member";
import { CharacterPreview } from "../../../components/character-preview";
import { TilesSkel } from "../../../components/skeleton";
import { thumb } from "../../../lib/thumbs";
import { Pick, Stepper, Select } from "../../../components/inputs";

interface Item { id: string; type: string; name: string; description: string | null; payload: Record<string, any>; coinPrice: number; minLevel: number | null; stockLimit: number | null; sold: number; gating: { type: string; value: number } | null; isDefault: boolean; active: boolean }
const blank = { type: "title", name: "", description: "", coinPrice: "100", minLevel: "", stockLimit: "", gateType: "", gateValue: "", payload: { text: "" } as Record<string, any> };
const nice = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function Colour({ value, onChange }: { value: number | undefined; onChange: (n: number) => void }) {
  return (<Select value={value ?? ""} onChange={(e) => onChange(+e.target.value)}>{value === undefined && <option value="">Choose</option>}{PALETTE.map((c) => <option key={c} value={c} style={{ background: hex(c) }}>{hex(c)}</option>)}</Select>);
}

const HEAD_ACC = ["headband", "glasses", "sunglasses", "cap", "beanie", "headphones", "bandana", "earrings", "towel"];
function useSeen() {
  const ref = useRef<HTMLDivElement>(null); const [seen, setSeen] = useState(false);
  useEffect(() => { const el = ref.current; if (!el) return; const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setSeen(true); io.disconnect(); } }, { rootMargin: "200px" }); io.observe(el); return () => io.disconnect(); }, []);
  return [ref, seen] as const;
}

/** One store item, drawn as what it is. Entrances, departures and effects move while the pointer is over them. */
function Tile({ i, onEdit, onToggle }: { i: Item; onEdit: () => void; onToggle: () => void }) {
  const [ref, seen] = useSeen();
  const [src, setSrc] = useState<string | null>(null);
  const [on, setOn] = useState(false);
  const spec = useMemo(() => {
    const data = [{ id: i.id, type: i.type, payload: i.payload }];
    if (i.type === "outfit") return { look: buildLook(null, { outfit: i.id }, data), focus: "full" as const };
    if (i.type === "shoes") return { look: buildLook(null, { shoes: i.id }, data), focus: "feet" as const };
    if (i.type === "accessory") return { look: buildLook(null, { accessories: [i.id] }, data), focus: HEAD_ACC.includes(String(i.payload.accessory)) ? "head" as const : "full" as const };
    if (i.type === "animation" || i.type === "effect") return { look: buildLook(null, {}, []), focus: "full" as const };
    return null;
  }, [i]);
  useEffect(() => { if (!seen || !spec) return; let dead = false; thumb(spec.look, spec.focus).then((u) => { if (!dead) setSrc(u); }).catch(() => {}); return () => { dead = true; }; }, [seen, spec]);
  const play = i.type === "animation" ? (i.payload.entrance !== undefined ? { kind: "entrance" as const, id: String(i.payload.entrance) } : { kind: "exit" as const, id: String(i.payload.exit) }) : null;
  const moves = !!play || i.type === "effect";
  return (
    <div className={"tile" + (i.active ? "" : " off")}>
      <div ref={ref} className={"art" + (on && moves ? " playing" : "")} onPointerEnter={() => moves && setOn(true)} onPointerLeave={() => setOn(false)} onClick={() => moves && setOn((v) => !v)}>
        <span className="kind">{TYPE_LABEL[i.type]}</span>
        {spec ? (src ? <img src={src} alt={i.name} /> : <span className="skel" style={{ width: 70, height: 140 }} />) : <span className="text">{String(i.payload.text ?? i.name)}</span>}
        {moves && on && <div className="live"><CharacterPreview look={spec!.look} height={190} play={play} anim={play ? "idle" : "celebrate"} /></div>}
        {moves && !on && <span className="hint">Hover to play</span>}
      </div>
      <h3>{i.name}</h3>
      <div className="meta">{i.coinPrice === 0 ? "Free" : `${i.coinPrice} coins`} · sold {i.sold}{i.stockLimit ? ` of ${i.stockLimit}` : ""}{i.isDefault ? " · everyone has it" : ""}{!i.active ? " · off" : ""}</div>
      <div className="meta">{[i.minLevel && `Level ${i.minLevel}`, i.gating && `${i.gating.value} ${i.gating.type === "visits" ? "visits" : i.gating.type === "level" ? "level" : "week streak"}`].filter(Boolean).join(" · ")}</div>
      <div className="btns"><button className="link" onClick={onEdit}>Edit</button><button className="link" onClick={onToggle}>{i.active ? "Turn off" : "Turn on"}</button></div>
    </div>
  );
}

export default function StoreAdmin() {
  const [items, setItems] = useState<Item[] | null>(null);
  const [showForm, setShowForm] = useState(false);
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
      setMsg(editing ? "Item saved" : "Item added"); setF(blank); setEditing(null); setShowForm(false); load();
    } catch (e) { setErr(errText(e)); }
  };
  const edit = (i: Item) => { setEditing(i.id); setShowForm(true); setF({ type: i.type, name: i.name, description: i.description ?? "", coinPrice: String(i.coinPrice), minLevel: i.minLevel ? String(i.minLevel) : "", stockLimit: i.stockLimit ? String(i.stockLimit) : "", gateType: i.gating?.type ?? "", gateValue: i.gating ? String(i.gating.value) : "", payload: i.payload }); window.scrollTo({ top: 0, behavior: "smooth" }); };
  const toggle = async (i: Item) => { try { await api(`/catalog/${i.id}`, "PATCH", { active: !i.active }); load(); } catch (e) { setErr(errText(e)); } };
  return (<>
    <div className="page-head"><h1>Rewards store</h1>{!showForm && <button onClick={() => { setShowForm(true); setEditing(null); setF(blank); }}>New item</button>}</div>
    {err && <p className="err">{err}</p>}{msg && <p className="ok">{msg}</p>}
    {showForm && <div className="card reveal">
      <h2>{editing ? "Edit item" : "New item"}</h2>
      <div className="row">
        <div><label htmlFor="it">Kind</label><Pick id="it" value={f.type} disabled={!!editing} onChange={(e) => setType(e.target.value)}>{TYPE_ORDER.map((t) => <option key={t} value={t}>{TYPE_LABEL[t]}</option>)}</Pick></div>
        <div><label htmlFor="in">Name</label><input id="in" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
        <div><label htmlFor="ip">Price in coins (0 = free, earned by conditions)</label><Stepper id="ip"  min={0} value={f.coinPrice} onChange={(e) => setF({ ...f, coinPrice: e.target.value })} /></div>
        <div><label htmlFor="il">Minimum level (optional)</label><Stepper id="il"  min={1} value={f.minLevel} onChange={(e) => setF({ ...f, minLevel: e.target.value })} /></div>
        <div><label htmlFor="is">Limited stock (optional)</label><Stepper id="is"  min={1} value={f.stockLimit} onChange={(e) => setF({ ...f, stockLimit: e.target.value })} /></div>
        <div><label htmlFor="id">Description (optional)</label><input id="id" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></div>
        <div><label htmlFor="gt">Condition (optional)</label><Pick id="gt" value={f.gateType} onChange={(e) => setF({ ...f, gateType: e.target.value })}><option value="">None</option><option value="visits">Total visits</option><option value="streak_weeks">Best streak, in weeks</option><option value="level">Level</option></Pick></div>
        <div><label htmlFor="gv">Condition number</label><Stepper id="gv"  min={1} value={f.gateValue} disabled={!f.gateType} onChange={(e) => setF({ ...f, gateValue: e.target.value })} /></div>
      </div>
      <h3 style={{ marginTop: 18 }}>What it gives</h3>
      <div className="row">
        {(f.type === "title" || f.type === "badge") && <div><label>Text shown on the character</label><input value={P.text ?? ""} maxLength={24} onChange={(e) => setP("text", e.target.value)} /></div>}
        {f.type === "effect" && <div><label>Effect</label><Select value={P.effect} onChange={(e) => setP("effect", e.target.value)}>{EFFECTS.map((x) => <option key={x}>{x}</option>)}</Select></div>}
        {f.type === "shoes" && <><div><label>Style</label><Select value={P.shoes} onChange={(e) => setP("shoes", e.target.value)}>{SHOES.map((x) => <option key={x} value={x}>{nice(x)}</option>)}</Select></div><div><label>Colour</label><Colour value={P.shoeColor} onChange={(n) => setP("shoeColor", n)} /></div></>}
        {f.type === "accessory" && <><div><label>Accessory</label><Select value={P.accessory} onChange={(e) => setP("accessory", e.target.value)}>{ACCESSORIES.map((x) => <option key={x} value={x}>{nice(x)}</option>)}</Select></div><div><label>Colour</label><Colour value={P.accColor} onChange={(n) => setP("accColor", n)} /></div></>}
        {f.type === "animation" && <><div><label>Plays</label><Select value={P.entrance !== undefined ? "entrance" : "exit"} onChange={(e) => setF({ ...f, payload: e.target.value === "entrance" ? { entrance: ENTRANCES[0] } : { exit: EXITS[0] } })}><option value="entrance">When arriving</option><option value="exit">When leaving</option></Select></div>
          <div><label>Animation</label><Select value={P.entrance ?? P.exit} onChange={(e) => setF({ ...f, payload: P.entrance !== undefined ? { entrance: e.target.value } : { exit: e.target.value } })}>{(P.entrance !== undefined ? ENTRANCES : EXITS).map((x) => <option key={x} value={x}>{nice(x)}</option>)}</Select></div></>}
        {f.type === "outfit" && <>
          <div><label>Top</label><Select value={P.top} onChange={(e) => setP("top", e.target.value)}>{TOPS.map((x) => <option key={x} value={x}>{nice(x)}</option>)}</Select></div><div><label>Top colour</label><Colour value={P.topColor} onChange={(n) => setP("topColor", n)} /></div>
          <div><label>Bottom</label><Select value={P.bottom} onChange={(e) => setP("bottom", e.target.value)}>{BOTTOMS.map((x) => <option key={x} value={x}>{nice(x)}</option>)}</Select></div><div><label>Bottom colour</label><Colour value={P.bottomColor} onChange={(n) => setP("bottomColor", n)} /></div>
          <div><label>Dress style (replaces top and bottom)</label><Select value={P.dress ?? "none"} onChange={(e) => setP("dress", e.target.value)}>{DRESSES.map((x) => <option key={x} value={x}>{nice(x)}</option>)}</Select></div></>}
      </div>
      <p style={{ display: "flex", gap: 8 }}><button onClick={save} disabled={f.name.trim().length < 2}>{editing ? "Save item" : "Add item"}</button><button className="ghost" onClick={() => { setEditing(null); setF(blank); setShowForm(false); }}>Cancel</button></p>
    </div>}
    {items === null ? <TilesSkel n={10} /> : TYPE_ORDER.filter((t) => items.some((i) => i.type === t)).map((t) => (
      <section key={t}>
        <div className="sec-head"><h2>{TYPE_LABEL[t]}</h2><span className="mute">{items.filter((i) => i.type === t).length === 1 ? "1 item" : `${items.filter((i) => i.type === t).length} items`}</span></div>
        <div className="tiles">{items.filter((i) => i.type === t).map((i) => <Tile key={i.id} i={i} onEdit={() => edit(i)} onToggle={() => toggle(i)} />)}</div>
      </section>))}
  </>);
}
