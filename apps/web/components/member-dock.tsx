"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Ic } from "./nav-icons";

export interface DockItem { href: string; label: string; icon: string; match: (path: string) => boolean }
export interface DockGroup { title: string; items: DockItem[] }

interface Props { groups: DockGroup[]; path: string; unread: number; onLogout?: () => void; grouped?: boolean }

/**
 * Phone navigation: no tab bar. One gold-ringed pill at the bottom centre shows the current page.
 * Tapping it grows the pill upward into the full menu, and back again.
 */
export function MemberDock({ groups, path, unread, onLogout, grouped = false }: Props) {
  const [open, setOpen] = useState(false);
  useEffect(() => { setOpen(false); }, [path]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, []);
  const all = groups.flatMap((g) => g.items);
  const here = all.find((i) => i.match(path)) ?? all[0];
  return (
    <div className={"dock" + (open ? " open" : "")}>
      <div className="dock-scrim" onClick={() => setOpen(false)} />
      <div className="dock-card">
        <div className="dock-scroll" aria-hidden={!open}>
          {grouped
            ? groups.map((g) => (<section key={g.title}><h2 className="dock-h">{g.title}</h2><div className="dock-grid">{g.items.map((i) => (
              <Link key={i.href} href={i.href} tabIndex={open ? 0 : -1} aria-current={i.match(path) ? "page" : undefined} onClick={() => setOpen(false)}>
                <Ic n={i.icon} size={22} />{i.label}
                {i.href === "/member/notifications" && unread > 0 && <b>{unread}</b>}
              </Link>
            ))}</div></section>))
            : <div className="dock-grid">{all.map((i) => (
              <Link key={i.href} href={i.href} tabIndex={open ? 0 : -1} aria-current={i.match(path) ? "page" : undefined} onClick={() => setOpen(false)}>
                <Ic n={i.icon} size={22} />{i.label}
                {i.href === "/member/notifications" && unread > 0 && <b>{unread}</b>}
              </Link>
            ))}</div>}
          {onLogout && <button type="button" className="dock-out ghost" tabIndex={open ? 0 : -1} onClick={onLogout}>Log out</button>}
        </div>
        <button type="button" className="dock-btn" aria-expanded={open} aria-label={open ? "Close menu" : "Open menu"} onClick={() => setOpen((v) => !v)}>
          <span className="orb" aria-hidden="true"><i /><i /></span>
          <span className="cur">{open ? "Close" : here.label}</span>
          {!open && unread > 0 && <b className="dot" aria-label={`${unread} unread`} />}
        </button>
      </div>
    </div>
  );
}
