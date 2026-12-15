"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { CharacterPreview, PREVIEW_ANIMS } from "../../../components/character-preview";
import { api, errText } from "../../../lib/api";
import { CharacterData, hex } from "../../../lib/member";
import { BUILDS, FACES, HAIR_COLORS, HAIR_STYLES, SKINS } from "@zivon/shared";

const nice = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export default function Character() {
  const [c, setC] = useState<CharacterData | null>(null);
  const [anim, setAnim] = useState("idle");
  const [err, setErr] = useState("");
  useEffect(() => { api<CharacterData>("/me/character").then(setC).catch((e) => setErr(errText(e))); }, []);
  if (!c) return err ? <p className="err">{err}</p> : <p className="mute">Loading…</p>;
  const set = async (patch: Partial<CharacterData["appearance"]>) => { setErr(""); try { setC(await api("/me/character/appearance", "PUT", patch)); } catch (e) { setErr(errText(e)); } };
  const equip = async (slot: "entrance" | "exit", itemId: string) => { setErr(""); try { setC(await api("/me/character/equip", "PUT", { slot, itemId })); } catch (e) { setErr(errText(e)); } };
  const a = c.appearance;
  const anims = c.owned.filter((o) => o.type === "animation");
  const title = c.owned.find((o) => o.id === c.equipped.title)?.name;
  return (<>
    <div className="page-head"><h1>My character</h1><Link href="/member/wardrobe">Open wardrobe</Link></div>
    {err && <p className="err">{err}</p>}
    <div className="m-split">
      <div>
        <div className="m-stage m-sticky"><CharacterPreview look={c.look} anim={anim} height={360} /></div>
        <div style={{ display: "flex", flexWrap: "wrap" }}>{PREVIEW_ANIMS.map(([k, l]) => <button key={k} className="m-chip" aria-pressed={anim === k} onClick={() => setAnim(k)}>{l}</button>)}</div>
        <p className="mute">Level {c.level}{title ? ` · ${title}` : ""}. Drag the character to turn it.</p>
      </div>
      <div>
        <div className="card">
          <h2>Look</h2>
          <label>Skin</label>
          <div className="m-swatches">{SKINS.map((s) => <button key={s} aria-label={`Skin ${hex(s)}`} aria-pressed={a.skin === s} style={{ background: hex(s) }} onClick={() => set({ skin: s })} />)}</div>
          <label>Build</label>
          <div>{BUILDS.map((b) => <button key={b} className="m-chip" aria-pressed={a.build === b} onClick={() => set({ build: b })}>{nice(b)}</button>)}</div>
          <label>Hair</label>
          <div>{HAIR_STYLES.map((h) => <button key={h} className="m-chip" aria-pressed={a.hair === h} onClick={() => set({ hair: h })}>{nice(h)}</button>)}</div>
          <label>Hair colour</label>
          <div className="m-swatches">{HAIR_COLORS.map((s) => <button key={s} aria-label={`Hair colour ${hex(s)}`} aria-pressed={a.hairColor === s} style={{ background: hex(s) }} onClick={() => set({ hairColor: s })} />)}</div>
          <label>Face</label>
          <div>{FACES.map((f) => <button key={f} className="m-chip" aria-pressed={a.face === f} onClick={() => set({ face: f })}>{nice(f)}</button>)}</div>
        </div>
        <div className="card">
          <h2>Entrance and departure</h2>
          <p className="mute">What everyone sees on the entrance screen when you arrive and leave. Unlock more in the store.</p>
          <label htmlFor="ent">Entrance</label>
          <select id="ent" value={anims.find((o) => o.payload.entrance === c.entrance)?.id ?? ""} onChange={(e) => equip("entrance", e.target.value)}>
            {anims.filter((o) => o.payload.entrance).map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select>
          <label htmlFor="ext">Departure</label>
          <select id="ext" value={anims.find((o) => o.payload.exit === c.exit)?.id ?? ""} onChange={(e) => equip("exit", e.target.value)}>
            {anims.filter((o) => o.payload.exit).map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select>
        </div>
      </div>
    </div>
  </>);
}
