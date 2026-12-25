"use client";
import { useEffect, useId, useRef, useState } from "react";
import { api } from "../lib/api";

const Icon = () => (<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>);

/** A: a rounded search bar with a magnifier, a clear button and a "/" shortcut. */
export function SearchBar(p: { value: string; onChange: (v: string) => void; placeholder?: string; id?: string; label?: string; autoFocus?: boolean }) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (e.key === "/" && !(t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) && !t?.isContentEditable) { e.preventDefault(); ref.current?.focus(); }
    };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, []);
  return (<div className={"sbar" + (p.value ? " has" : "")}>
    <Icon />
    <input ref={ref} id={p.id} type="search" aria-label={p.label ?? "Search"} placeholder={p.placeholder ?? "Search"} value={p.value} autoFocus={p.autoFocus} autoComplete="off"
      onChange={(e) => p.onChange(e.target.value)} onKeyDown={(e) => { if (e.key === "Escape") { p.onChange(""); ref.current?.blur(); } }} />
    {p.value ? <button type="button" className="sclr" aria-label="Clear search" onClick={() => { p.onChange(""); ref.current?.focus(); }}>×</button> : <kbd>/</kbd>}
  </div>);
}

export interface Person { id: string; fullName: string; phone: string; memberCode?: string | null; kind?: string; status?: string; note?: string | null }
/** Why this person is near the top: money due and ending plans stand out. */
export const Note = ({ text }: { text?: string | null }) => (text ? <em className={"why" + (/due|Ends|Ended/.test(text) ? " hot" : "")}>{text}</em> : null);
const hl = (t: string, q: string) => {
  const i = q ? t.toLowerCase().indexOf(q.toLowerCase()) : -1;
  return i < 0 ? t : <>{t.slice(0, i)}<mark>{t.slice(i, i + q.length)}</mark>{t.slice(i + q.length)}</>;
};
const initials = (n: string) => n.split(/\s+/).slice(0, 2).map((x) => x[0]).join("").toUpperCase();

/** B: a command-palette member finder. One bar, matching rows with the match marked, arrow keys and Enter. */
export function MemberFinder(p: { onPick: (h: Person) => void; filter?: (h: Person) => boolean; placeholder?: string; autoFocus?: boolean; id?: string; label?: string; width?: number }) {
  const [q, setQ] = useState(""); const [hits, setHits] = useState<Person[] | null>(null); const [sel, setSel] = useState(0);
  const uid = useId();
  useEffect(() => {
    const s = q.trim();
    if (s.length < 2) { setHits(null); return; }
    let live = true;
    const t = setTimeout(() => api<Person[]>(`/people?q=${encodeURIComponent(s)}`).then((r) => { if (live) { setHits((p.filter ? r.filter(p.filter) : r).slice(0, 8)); setSel(0); } }).catch(() => live && setHits([])), 220);
    return () => { live = false; clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);
  const pick = (h: Person) => { p.onPick(h); setQ(""); setHits(null); };
  const s = q.trim();
  return (<div className="pal" style={p.width ? { maxWidth: p.width } : undefined}>
    {p.label && <label htmlFor={p.id ?? uid}>{p.label}</label>}
    <div className="pal-box">
      <div className="pal-bar"><Icon />
        <input id={p.id ?? uid} role="combobox" aria-expanded={!!hits?.length} aria-controls={uid + "l"} autoComplete="off" autoFocus={p.autoFocus} value={q}
          placeholder={p.placeholder ?? "Find a member by name, phone or ID"} onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown" && hits?.length) { e.preventDefault(); setSel((x) => Math.min(hits.length - 1, x + 1)); }
            else if (e.key === "ArrowUp") { e.preventDefault(); setSel((x) => Math.max(0, x - 1)); }
            else if (e.key === "Enter" && hits?.[sel]) { e.preventDefault(); pick(hits[sel]); }
            else if (e.key === "Escape") { setQ(""); setHits(null); }
          }} />
        {q ? <button type="button" className="sclr" aria-label="Clear" onClick={() => setQ("")}>×</button> : <kbd>Esc</kbd>}
      </div>
      {s.length >= 2 && (<div className="pal-res" id={uid + "l"} role="listbox">
        {hits === null ? <div className="pal-none">Searching…</div>
          : hits.length === 0 ? <div className="pal-none">No member matches “{s}”</div>
          : hits.map((h, i) => (<button type="button" role="option" aria-selected={i === sel} key={h.id} className={"pal-row" + (i === sel ? " sel" : "")} onMouseEnter={() => setSel(i)} onClick={() => pick(h)}>
              <span className="av">{initials(h.fullName)}</span><span className="pn">{hl(h.fullName, s)}<Note text={h.note} /></span><small>{h.memberCode ? hl(h.memberCode, s) : hl(h.phone, s)}</small></button>))}
      </div>)}
      {s.length >= 2 && hits && hits.length > 0 && (<div className="pal-foot"><span><kbd>↑</kbd> <kbd>↓</kbd> move</span><span><kbd>Enter</kbd> choose</span><span className="pc">{hits.length} {hits.length === 1 ? "match" : "matches"}</span></div>)}
    </div>
  </div>);
}

/** The member who was picked, with a way to change. */
export function Chosen(p: { name: string; sub?: string | null; onChange: () => void }) {
  return (<div className="chosen"><span className="av">{initials(p.name)}</span><strong>{p.name}</strong>{p.sub && <small>{p.sub}</small>}<button type="button" className="ghost small" onClick={p.onChange}>Change</button></div>);
}
