"use client";
import { Children, Fragment, isValidElement, type ReactElement, type ReactNode } from "react";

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
  return (<div className="tiles" role="radiogroup" id={p.id} aria-label={p["aria-label"]}>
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
