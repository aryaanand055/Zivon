"use client";
import Link from "next/link";
import { Select } from "../../../components/inputs";
import { useEffect, useRef, useState } from "react";
import { thumb } from "../../../lib/thumbs";
import { CharacterPreview, PREVIEW_ANIMS } from "../../../components/character-preview";
import { api, errText } from "../../../lib/api";
import { CatalogItem, CharacterData, hex, TYPE_LABEL, TYPE_ORDER } from "../../../lib/member";
import { BEARDS, BUILDS, FACES, HAIR_COLORS, HAIR_STYLES, MUSTACHES, SKINS } from "@zivon/shared";

const nice = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

type Feat = "skin" | "build" | "hair" | "hairColor" | "face" | "mustache" | "beard" | "beardColor" | "pose";
const FEATS: [Feat, string][] = [["skin", "Skin"], ["build", "Build"], ["hair", "Hair"], ["hairColor", "Hair colour"], ["face", "Face"], ["mustache", "Moustache"], ["beard", "Beard"], ["beardColor", "Beard colour"], ["pose", "Pose"]];

/** A small picture of the character wearing one option. Drawn only once it scrolls into view; the old picture stays until the new one is ready. */
function Thumb({ look, patch, focus }: { look: Record<string, unknown>; patch: Record<string, unknown>; focus: "full" | "head" }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [seen, setSeen] = useState(false);
  const [src, setSrc] = useState("");
  useEffect(() => { const el = ref.current; if (!el) return; const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setSeen(true); io.disconnect(); } }, { rootMargin: "120px" }); io.observe(el); return () => io.disconnect(); }, []);
  const key = JSON.stringify(patch) + JSON.stringify(look);
  useEffect(() => { if (!seen) return; let dead = false; thumb({ ...look, ...patch }, focus).then((u) => { if (!dead) setSrc(u); }).catch(() => {}); return () => { dead = true; }; }, [seen, key, focus]); // eslint-disable-line react-hooks/exhaustive-deps
  return <span ref={ref} className={"cp-th " + focus}>{src ? <img src={src} alt="" draggable={false} /> : <i className="skel" />}</span>;
}

type Tab = "look" | "wardrobe" | "moves";
const TABS: [Tab, string][] = [["look", "Look"], ["wardrobe", "Wardrobe"], ["moves", "Entrance and exit"]];

export default function Character() {
  const [c, setC] = useState<CharacterData | null>(null);
  const [anim, setAnim] = useState("idle");
  const [tab, setTab] = useState<Tab>("look");
  const [feat, setFeat] = useState<Feat>("hair");
  const [ph, setPh] = useState(240);
  const [err, setErr] = useState("");
  useEffect(() => {
    api<CharacterData>("/me/character").then(setC).catch((e) => setErr(errText(e)));
    setPh(window.innerWidth > 760 ? 360 : 230);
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
    <div className="cp">
      <div className="cp-stage">
        <div className="m-stage"><CharacterPreview look={c.look} anim={anim} height={ph} /></div>
        <p className="mute cp-lvl">Level {c.level}{title ? ` · ${title}` : ""}. Drag the character to turn it.</p>
        <div className="cp-poses">{PREVIEW_ANIMS.map(([k, l]) => <button key={k} className="m-chip" aria-pressed={anim === k} onClick={() => setAnim(k)}>{l}</button>)}</div>
        {tab === "look" && <div className="cp-feats" role="tablist" aria-label="Feature">{FEATS.map(([k, l]) => <button key={k} role="tab" aria-selected={feat === k} onClick={() => setFeat(k)}>{l}</button>)}</div>}
      </div>
      <div className="cp-main">
        <div className="tabs" role="tablist">{TABS.map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{l}</button>)}</div>
        <div key={tab} className="page-in">
        {tab === "look" && (
          <div className="card cp-sec">
            <h2>{FEATS.find((f) => f[0] === feat)![1]}</h2>
            {feat === "skin" && <div className="cp-sw">{SKINS.map((x) => <button key={x} aria-label={`Skin ${hex(x)}`} aria-pressed={a.skin === x} style={{ background: hex(x) }} onClick={() => set({ skin: x })} />)}</div>}
            {feat === "hairColor" && <div className="cp-sw">{HAIR_COLORS.map((x) => <button key={x} aria-label={`Hair colour ${hex(x)}`} aria-pressed={a.hairColor === x} style={{ background: hex(x) }} onClick={() => set({ hairColor: x })} />)}</div>}
            {feat === "beardColor" && <div className="cp-sw">{HAIR_COLORS.map((x) => <button key={x} aria-label={`Beard colour ${hex(x)}`} aria-pressed={(a.beardColor ?? a.hairColor) === x} style={{ background: hex(x) }} onClick={() => set({ beardColor: x })} />)}</div>}
            {feat === "build" && <div className="cp-grid">{BUILDS.map((x) => <button key={x} className="cp-opt" aria-pressed={a.build === x} onClick={() => set({ build: x })}><Thumb look={c.look} patch={{ build: x }} focus="full" /><span>{nice(x)}</span></button>)}</div>}
            {feat === "hair" && <div className="cp-grid">{HAIR_STYLES.map((x) => <button key={x} className="cp-opt" aria-pressed={a.hair === x} onClick={() => set({ hair: x })}><Thumb look={c.look} patch={{ hair: x }} focus="head" /><span>{nice(x)}</span></button>)}</div>}
            {feat === "face" && <div className="cp-grid">{FACES.map((x) => <button key={x} className="cp-opt" aria-pressed={a.face === x} onClick={() => set({ face: x })}><Thumb look={c.look} patch={{ face: x }} focus="head" /><span>{nice(x)}</span></button>)}</div>}
            {feat === "mustache" && <div className="cp-grid">{MUSTACHES.map((x) => <button key={x} className="cp-opt" aria-pressed={(a.mustache ?? "none") === x} onClick={() => set({ mustache: x })}><Thumb look={c.look} patch={{ mustache: x }} focus="head" /><span>{nice(x)}</span></button>)}</div>}
            {feat === "beard" && <div className="cp-grid">{BEARDS.map((x) => <button key={x} className="cp-opt" aria-pressed={(a.beard ?? "none") === x} onClick={() => set({ beard: x })}><Thumb look={c.look} patch={{ beard: x }} focus="head" /><span>{nice(x)}</span></button>)}</div>}
            {feat === "pose" && <div className="cp-grid">{PREVIEW_ANIMS.map(([k, l]) => <button key={k} className="cp-opt cp-text" aria-pressed={anim === k} onClick={() => setAnim(k)}><span>{l}</span></button>)}</div>}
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
