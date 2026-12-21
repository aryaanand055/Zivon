"use client";
import Link from "next/link";
import { useEffect, useState } from "react";

export interface DockItem { href: string; label: string; hint: string; match: (path: string) => boolean }
export interface DockGroup { title: string; items: DockItem[] }

interface Props { groups: DockGroup[]; path: string; unread: number; onLogout: () => void }

/**
 * Phone navigation: no tab bar. A single gold orb sits at the bottom centre, with the name of the
 * page beside it. Tapping it rises a full-screen index of every page, set in large type.
 */
export function MemberDock({ groups, path, unread, onLogout }: Props) {
  const [open, setOpen] = useState(false);
  useEffect(() => { setOpen(false); }, [path]);
  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", k);
    return () => { window.removeEventListener("keydown", k); document.body.style.overflow = ""; };
  }, [open]);
  const all = groups.flatMap((g) => g.items);
  const here = all.find((i) => i.match(path)) ?? all[0];
  let n = 0;
  return (
    <div className={"dock" + (open ? " open" : "")}>
      <div className="dock-index" role="dialog" aria-modal="true" aria-label="All pages" aria-hidden={!open}>
        <div className="dock-scroll">
          {groups.map((g) => (
            <section key={g.title}>
              <h2>{g.title}</h2>
              <ul>{g.items.map((i) => {
                n += 1;
                const badge = i.href === "/member/notifications" && unread > 0;
                return (<li key={i.href} style={{ "--n": n } as React.CSSProperties}>
                  <Link href={i.href} tabIndex={open ? 0 : -1} aria-current={i.match(path) ? "page" : undefined}>
                    <span className="no">{String(n).padStart(2, "0")}</span>
                    <span className="nm">{i.label}{badge && <b>{unread}</b>}</span>
                    <span className="ht">{i.hint}</span>
                  </Link></li>);
              })}</ul>
            </section>
          ))}
          <button type="button" className="dock-out" tabIndex={open ? 0 : -1} onClick={onLogout}>Log out</button>
        </div>
      </div>
      <button type="button" className="dock-btn" aria-expanded={open} aria-label={open ? "Close menu" : "Open menu"} onClick={() => setOpen((v) => !v)}>
        <span className="orb" aria-hidden="true"><i /><i /></span>
        <span className="cur">{open ? "Close" : here.label}</span>
        {!open && unread > 0 && <b className="dot" aria-label={`${unread} unread`} />}
      </button>
    </div>
  );
}
