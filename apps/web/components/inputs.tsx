"use client";
import { fuzzyScore } from "@zivon/shared";
import { Children, Fragment, isValidElement, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactElement, type ReactNode } from "react";
import { createPortal } from "react-dom";

type Ev = { target: { value: string } };
const ev = (value: string): Ev => ({ target: { value } });

type Opt = { value: string; label: ReactNode };
function options(children: ReactNode, out: Opt[] = []): Opt[] {
  Children.forEach(children, (c) => {
    if (!isValidElement(c)) return;
    const el = c as ReactElement<{ value?: string | number; children?: ReactNode }>;
    if (el.type === Fragment) options(el.props.children, out);
    else if (el.type === "option") out.push({ value: String(el.props.value ?? el.props.children ?? ""), label: el.props.children });
  });
  return out;
}

/** A select drawn as tiles: same props and onChange as a native select, so it drops in. */
export function Pick(p: { value: string | number; // eslint-disable-next-line @typescript-eslint/no-explicit-any
  onChange: (e: any) => void; children: ReactNode; disabled?: boolean; id?: string; "aria-label"?: string }) {
  const opts = options(p.children);
  return (<div className="pick" role="radiogroup" id={p.id} aria-label={p["aria-label"]}>
    {opts.map((o) => (<button type="button" role="radio" aria-checked={String(p.value) === o.value} key={o.value} disabled={p.disabled}
      className={String(p.value) === o.value ? "on" : ""} onClick={() => p.onChange(ev(o.value))}>{o.label}</button>))}
  </div>);
}

/** A number field with − and +, same props and onChange as a number input. */
export function Stepper(p: { value: string | number; // eslint-disable-next-line @typescript-eslint/no-explicit-any
  onChange: (e: any) => void; min?: number | string; max?: number | string; step?: number | string; disabled?: boolean; id?: string; required?: boolean; "aria-label"?: string; prefix?: string; style?: React.CSSProperties }) {
  const step = Number(p.step ?? 1), min = p.min === undefined ? undefined : Number(p.min), max = p.max === undefined ? undefined : Number(p.max), cur = p.value === "" || p.value === undefined ? NaN : Number(p.value);
  const clamp = (n: number) => Math.min(max ?? Infinity, Math.max(min ?? -Infinity, +n.toFixed(4)));
  const bump = (d: number) => p.onChange(ev(String(clamp((Number.isNaN(cur) ? min ?? 0 : cur) + d * step))));
  return (<div className={"stp" + (p.disabled ? " off" : "")} style={p.style}>
    <button type="button" tabIndex={-1} aria-label="Less" disabled={p.disabled || cur <= (min ?? -Infinity)} onClick={() => bump(-1)}>−</button>
    {p.prefix && <i>{p.prefix}</i>}
    <input id={p.id} aria-label={p["aria-label"]} inputMode="decimal" type="text" disabled={p.disabled} required={p.required} value={p.value as string}
      onChange={(e) => { const v = e.target.value.replace(/[^\d.\-]/g, ""); p.onChange(ev(v)); }}
      onKeyDown={(e) => { if (e.key === "ArrowUp") { e.preventDefault(); bump(1); } if (e.key === "ArrowDown") { e.preventDefault(); bump(-1); } }} />
    <button type="button" tabIndex={-1} aria-label="More" disabled={p.disabled || cur >= (max ?? Infinity)} onClick={() => bump(1)}>+</button>
  </div>);
}

/** The item as a hang tag: name and price are written on the tag itself. */
export function PriceTag(p: { nameLabel?: string; name: string; onName: (v: string) => void; price: string; onPrice: (v: string) => void; priceLabel?: string; nameId?: string; priceId?: string; required?: boolean; note?: ReactNode }) {
  return (<div className="ptag">
    <div className="pt-n"><label htmlFor={p.nameId}>{p.nameLabel ?? "Name"}</label><input id={p.nameId} value={p.name} required={p.required} onChange={(e) => p.onName(e.target.value)} /></div>
    <div className="pt-p"><label htmlFor={p.priceId}>{p.priceLabel ?? "Price, GST included"}</label><span><i>₹</i><input id={p.priceId} inputMode="decimal" value={p.price} required={p.required} onChange={(e) => p.onPrice(e.target.value.replace(/[^\d.]/g, ""))} /></span></div>
    {p.note && <div className="pt-x">{p.note}</div>}
  </div>);
}

const textOf = (n: ReactNode): string => n == null || typeof n === "boolean" ? "" : Array.isArray(n) ? n.map(textOf).join("") : typeof n === "object" ? textOf((n as ReactElement<{ children?: ReactNode }>).props?.children) : String(n);

/**
 * A dropdown drawn in the page (so the custom cursor keeps working): same props and onChange as a native select,
 * with type-to-search. Keys: type to filter, ↑ ↓ to move, Enter to choose, Esc to close.
 */
export function Select(p: { value: string | number | undefined; // eslint-disable-next-line @typescript-eslint/no-explicit-any
  onChange: (e: any) => void; children: ReactNode; disabled?: boolean; id?: string; required?: boolean; className?: string; style?: React.CSSProperties; "aria-label"?: string; onBlur?: () => void }) {
  const opts = useMemo(() => options(p.children).map((o) => ({ ...o, text: textOf(o.label) })), [p.children]);
  const cur = String(p.value ?? "");
  const selected = opts.find((o) => o.value === cur);
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [hi, setHi] = useState(0);
  const [pos, setPos] = useState<{ left: number; top: number; width: number; up: boolean; max: number } | null>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const uid = useId();
  // Phones get a sheet fixed to the bottom of the screen; a box hung off the field drifts when the page scrolls.
  const [sheet, setSheet] = useState<{ title: string; lift: number; room: number } | null>(null);
  const searchable = opts.length > (sheet ? 10 : 6);
  // Typing tolerates spelling slips; the closest matches come first.
  const shown = q ? opts.map((o) => ({ o, s: o.text.toLowerCase().includes(q.toLowerCase()) ? 101 : fuzzyScore(q, o.text) })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s).map((x) => x.o) : opts;

  const place = () => {
    const r = btn.current?.getBoundingClientRect(); if (!r) return;
    const below = window.innerHeight - r.bottom, above = r.top, want = Math.min(340, opts.length * 38 + (searchable ? 52 : 8));
    const up = below < want && above > below;
    setPos({ left: r.left, top: up ? r.top - 6 : r.bottom + 6, width: Math.max(r.width, 200), up, max: Math.max(160, Math.min(340, (up ? above : below) - 16)) });
  };
  useLayoutEffect(() => { if (open && !sheet) place(); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!open || !sheet) return;
    // Hold the page still, and sit above the on-screen keyboard when the search box brings it up.
    const was = document.body.style.overflow; document.body.style.overflow = "hidden";
    const vv = window.visualViewport;
    const fit = () => { if (vv) setSheet((s) => s && { ...s, lift: Math.max(0, window.innerHeight - vv.height - vv.offsetTop), room: vv.height }); };
    fit(); vv?.addEventListener("resize", fit); vv?.addEventListener("scroll", fit);
    return () => { document.body.style.overflow = was; vv?.removeEventListener("resize", fit); vv?.removeEventListener("scroll", fit); };
  }, [open, !!sheet]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => { const t = e.target as Node; if (!btn.current?.contains(t) && !list.current?.contains(t)) close(); };
    const move = () => place();
    document.addEventListener("pointerdown", away); window.addEventListener("resize", move); window.addEventListener("scroll", move, true);
    return () => { document.removeEventListener("pointerdown", away); window.removeEventListener("resize", move); window.removeEventListener("scroll", move, true); };
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { list.current?.querySelector<HTMLElement>('[data-hi="1"]')?.scrollIntoView({ block: "nearest" }); }, [hi, open, q]);

  function close() { setOpen(false); setQ(""); p.onBlur?.(); }
  function openList(seed = "") {
    if (p.disabled) return;
    const label = btn.current?.parentElement?.querySelector("label")?.textContent?.trim();
    setSheet(window.matchMedia("(max-width: 700px)").matches ? { title: p["aria-label"] || label || "Choose", lift: 0, room: window.innerHeight } : null);
    setQ(seed); setHi(Math.max(0, (seed ? opts : opts).findIndex((o) => o.value === cur))); setOpen(true);
  }
  function choose(v: string) { p.onChange(ev(v)); setOpen(false); setQ(""); btn.current?.focus({ preventScroll: true }); }
  function key(e: React.KeyboardEvent) {
    if (!open) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) { e.preventDefault(); openList(); }
      else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); openList(e.key); setHi(0); }
      return;
    }
    if (e.key === "ArrowDown") { e.preventDefault(); setHi((h) => Math.min(shown.length - 1, h + 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setHi((h) => Math.max(0, h - 1)); }
    else if (e.key === "Home") { e.preventDefault(); setHi(0); } else if (e.key === "End") { e.preventDefault(); setHi(shown.length - 1); }
    else if (e.key === "Enter") { e.preventDefault(); if (shown[hi]) choose(shown[hi].value); }
    else if (e.key === "Escape") { e.preventDefault(); close(); btn.current?.focus(); }
    else if (e.key === "Tab") close();
    else if (!searchable && e.key.length === 1 && !e.ctrlKey && !e.metaKey) { const i = shown.findIndex((o) => o.text.toLowerCase().startsWith(e.key.toLowerCase())); if (i >= 0) setHi(i); }
    else if (e.key === "Backspace" && !searchable) setQ("");
  }
  return (<>
    <button type="button" ref={btn} id={p.id} className={"sel" + (open ? " open" : "") + (selected && selected.value !== "" ? "" : " ph") + (p.className ? " " + p.className : "")} style={p.style}
      role="combobox" aria-haspopup="listbox" aria-expanded={open} aria-controls={uid} aria-label={p["aria-label"]} aria-required={p.required} disabled={p.disabled}
      onClick={() => (open ? close() : openList())} onKeyDown={key}>
      <span>{selected ? selected.label : "Choose…"}</span><i aria-hidden="true" />
    </button>
    {open && (sheet || pos) && createPortal(
      <div ref={list} className={sheet ? "sel-sheet" : undefined}>
        {sheet && <div className="sel-scrim" onClick={close} />}
        <div id={uid} role="listbox" aria-label={sheet?.title} className={"sel-pop" + (!sheet && pos!.up ? " up" : "")}
          style={sheet ? { bottom: sheet.lift, maxHeight: Math.round(sheet.room * 0.75) } : { left: pos!.left, top: pos!.top, width: pos!.width, maxHeight: pos!.max }} onKeyDown={key}>
          {sheet && <div className="sel-head"><strong>{sheet.title}</strong><button type="button" onClick={close}>Close</button></div>}
          {searchable && <input autoFocus={!sheet} className="sel-q" placeholder="Type to search" aria-label="Search options" value={q} onChange={(e) => { setQ(e.target.value); setHi(0); }} onKeyDown={key} />}
          <div className="sel-opts" style={sheet ? undefined : { maxHeight: pos!.max - (searchable ? 52 : 8) }}>
            {shown.length === 0 ? <div className="sel-none">No match</div> : shown.map((o, i) => (
              <div key={o.value + i} role="option" aria-selected={o.value === cur} data-hi={i === hi ? 1 : 0} className={"sel-o" + (o.value === cur ? " on" : "") + (i === hi ? " hi" : "")}
                onPointerEnter={() => setHi(i)} onClick={() => choose(o.value)}>{o.label}</div>))}
          </div>
        </div>
      </div>, document.body)}
  </>);
}
