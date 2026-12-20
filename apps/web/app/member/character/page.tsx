"use client";
import Link from "next/link";
import { Select } from "../../../components/inputs";
import { useEffect, useState } from "react";
import { CharacterPreview, PREVIEW_ANIMS } from "../../../components/character-preview";
import { api, errText } from "../../../lib/api";
import { CatalogItem, CharacterData, hex, TYPE_LABEL, TYPE_ORDER } from "../../../lib/member";
import { BEARDS, BUILDS, FACES, HAIR_COLORS, HAIR_STYLES, MUSTACHES, SKINS } from "@zivon/shared";

const nice = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

type Tab = "look" | "wardrobe" | "moves";
const TABS: [Tab, string][] = [["look", "Look"], ["wardrobe", "Wardrobe"], ["moves", "Entrance and exit"]];

export default function Character() {
  const [c, setC] = useState<CharacterData | null>(null);
  const [anim, setAnim] = useState("idle");
  const [tab, setTab] = useState<Tab>("look");
  const [err, setErr] = useState("");
  useEffect(() => {
    api<CharacterData>("/me/character").then(setC).catch((e) => setErr(errText(e)));
    const t = new URLSearchParams(window.location.search).get("tab");
    if (t === "wardrobe" || t === "moves") setTab(t);
  }, []);
  if (!c) return err ? <p className="err">{err}</p> : <div className="skel" style={{ height: 420, borderRadius: 28 }} />;
  const call = async (path: string, body: object) => { setErr(""); try { setC(await api(path, "PUT", body)); } catch (e) { setErr(errText(e)); } };
  const set = (patch: Partial<CharacterData["appearance"]>) => call("/me/character/appearance", patch);
  const equip = (slot: "entrance" | "exit", itemId: string) => call("/me/character/equip", { slot, itemId });
  const a = c.appearance;
  const anims = c.owned.filter((o) => o.type === "animation");
  const title = c.owned.find((o) => o.id === c.equipped.title)?.name;
  const eq = c.equipped, accs = eq.accessories ?? [];
  const isOn = (i: CatalogItem) => i.type === "accessory" ? accs.includes(i.id) : (eq as Record<string, unknown>)[i.type] === i.id;
  const toggle = (i: CatalogItem) => {
    const on = isOn(i);
    if (i.type === "accessory") return call("/me/character/equip", { slot: "accessory", itemIds: on ? accs.filter((x) => x !== i.id) : [...accs, i.id] });
    return call("/me/character/equip", { slot: i.type, itemId: on ? null : i.id });
  };
  const types = TYPE_ORDER.filter((t) => t !== "animation" && (c.owned.some((o) => o.type === t) || c.locked.some((o) => o.type === t)));
  return (<>
    <div className="page-head"><h1>My character</h1><Link href="/member/rewards">Get more in the store</Link></div>
    {err && <p className="err" role="alert">{err}</p>}
    <div className="m-split">
      <div>
        <div className="m-stage m-sticky"><CharacterPreview look={c.look} anim={anim} height={360} /></div>
        <div style={{ display: "flex", flexWrap: "wrap" }}>{PREVIEW_ANIMS.map(([k, l]) => <button key={k} className="m-chip" aria-pressed={anim === k} onClick={() => setAnim(k)}>{l}</button>)}</div>
        <p className="mute">Level {c.level}{title ? ` · ${title}` : ""}. Drag the character to turn it.</p>
      </div>
      <div>
        <div className="tabs" role="tablist">{TABS.map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{l}</button>)}</div>
        <div key={tab} className="page-in">
        {tab === "look" && (
          <div className="card">
            <label style={{ marginTop: 0 }}>Skin</label>
            <div className="m-swatches">{SKINS.map((s) => <button key={s} aria-label={`Skin ${hex(s)}`} aria-pressed={a.skin === s} style={{ background: hex(s) }} onClick={() => set({ skin: s })} />)}</div>
            <label>Build</label>
            <div>{BUILDS.map((b) => <button key={b} className="m-chip" aria-pressed={a.build === b} onClick={() => set({ build: b })}>{nice(b)}</button>)}</div>
            <label>Hair</label>
            <div>{HAIR_STYLES.map((h) => <button key={h} className="m-chip" aria-pressed={a.hair === h} onClick={() => set({ hair: h })}>{nice(h)}</button>)}</div>
            <label>Hair colour</label>
            <div className="m-swatches">{HAIR_COLORS.map((s) => <button key={s} aria-label={`Hair colour ${hex(s)}`} aria-pressed={a.hairColor === s} style={{ background: hex(s) }} onClick={() => set({ hairColor: s })} />)}</div>
            <label>Moustache</label>
            <div>{MUSTACHES.map((m) => <button key={m} className="m-chip" aria-pressed={(a.mustache ?? "none") === m} onClick={() => set({ mustache: m })}>{nice(m)}</button>)}</div>
            <label>Beard</label>
            <div>{BEARDS.map((b) => <button key={b} className="m-chip" aria-pressed={(a.beard ?? "none") === b} onClick={() => set({ beard: b })}>{nice(b)}</button>)}</div>
            <label>Beard colour</label>
            <div className="m-swatches">{HAIR_COLORS.map((s) => <button key={s} aria-label={`Beard colour ${hex(s)}`} aria-pressed={(a.beardColor ?? a.hairColor) === s} style={{ background: hex(s) }} onClick={() => set({ beardColor: s })} />)}</div>
            <label>Face</label>
            <div>{FACES.map((f) => <button key={f} className="m-chip" aria-pressed={a.face === f} onClick={() => set({ face: f })}>{nice(f)}</button>)}</div>
          </div>)}
        {tab === "wardrobe" && (<>
          {types.map((t) => (
            <div className="card" key={t}>
              <h2>{TYPE_LABEL[t]}</h2>
              <ul className="m-list">
                {c.owned.filter((o) => o.type === t).map((i) => (
                  <li key={i.id} className="m-item"><span className="t">{i.name}</span>
                    <button className={isOn(i) ? "small" : "ghost small"} aria-pressed={isOn(i)} onClick={() => toggle(i)}>{isOn(i) ? "Remove" : "Wear"}</button></li>))}
                {c.locked.filter((o) => o.type === t).map((i) => (
                  <li key={i.id} className="m-item" style={{ opacity: .7 }}><div><span className="t">{i.name}</span><div className="mute">{i.soldOut ? "Sold out" : i.lockedBy ?? (i.coinPrice ? `${i.coinPrice} coins in the store` : "Free in the store")}</div></div><span className="pill off">Locked</span></li>))}
              </ul>
            </div>))}
          <p className="mute">Accessories: up to 3 at a time.</p>
        </>)}
        {tab === "moves" && (
          <div className="card">
            <p className="mute" style={{ marginTop: 0 }}>What everyone sees on the entrance screen when you arrive and leave. Unlock more in the store.</p>
            <label htmlFor="ent">Entrance</label>
            <Select id="ent" value={anims.find((o) => o.payload.entrance === c.entrance)?.id ?? ""} onChange={(e) => equip("entrance", e.target.value)}>
              {anims.filter((o) => o.payload.entrance).map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</Select>
            <label htmlFor="ext">Departure</label>
            <Select id="ext" value={anims.find((o) => o.payload.exit === c.exit)?.id ?? ""} onChange={(e) => equip("exit", e.target.value)}>
              {anims.filter((o) => o.payload.exit).map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</Select>
          </div>)}
        </div>
      </div>
    </div>
  </>);
}
