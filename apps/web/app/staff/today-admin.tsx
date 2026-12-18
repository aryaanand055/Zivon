"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api, errText, FLAG_TEXT, money, timeOf } from "../../lib/api";
import { useRouter } from "next/navigation";
import { Bar } from "../../components/skeleton";
import { Dial, RingKey } from "../../components/dial";

interface Row { id: string; checkInAt: string; flags: string[]; person: { id: string; fullName: string; member: { memberCode: string } | null } }
interface Dash {
  occupancy: number; staffInside: number; todaysVisitors: number; flaggedCount: number; flagged: Row[];
  memberships: { active: number; expiringIn7Days: number; expiredLast30Days: number };
  endingSoon: { subscriptionId: string; personId: string; name: string; code: string | null; packageName: string; endDate: string }[];
  visits7: { day: string; count: number }[];
  balancesDue: { count: number; totalPaise: number; top: { subscriptionId: string; personId: string; name: string; packageName: string; duePaise: number }[] };
  revenue: { todayPaise: number; monthPaise: number };
}
interface Live { members: Row[]; staff: Row[] }
interface Scan { id: string; deviceUserId: string; scannedAt: string; processResult: string | null }

const ListSkel = () => <div role="status" aria-label="Loading">{[0, 1, 2].map((i) => <div key={i} style={{ padding: "12px 0", borderBottom: "1px solid var(--line)" }}><Bar w={`${55 - i * 8}%`} /></div>)}</div>;

export default function AdminToday() {
  const [d, setD] = useState<Dash | null>(null);
  const [live, setLive] = useState<Live | null>(null);
  const [feed, setFeed] = useState<Scan[] | null>(null);
  const [error, setError] = useState("");
  const [cap, setCap] = useState(40);
  const [hot, setHot] = useState<RingKey | null>(null);
  const router = useRouter();
  useEffect(() => { api<{ capacity?: number }>("/settings").then((s) => { if (s.capacity) setCap(s.capacity); }).catch(() => {}); }, []);
  const load = useCallback(async () => {
    try { const [a, b, c] = await Promise.all([api<Dash>("/dashboard"), api<Live>("/attendance/live"), api<Scan[]>("/attendance/feed?limit=8")]); setD(a); setLive(b); setFeed(c); setError(""); }
    catch (e) { setError(errText(e)); }
  }, []);
  useEffect(() => { load(); const t = setInterval(load, 15_000); return () => clearInterval(t); }, [load]);
  if (error && !d) return <p className="err">{error}</p>;

  return (<>
    <div className="page-head"><h1>Today</h1>
      <span style={{ display: "flex", gap: 18, alignItems: "center" }}>{d?.flaggedCount ? <Link className="flagchip" href="/staff/attendance">{d.flaggedCount} {d.flaggedCount === 1 ? "scan" : "scans"} to review →</Link> : null}<Link href="/staff/members/new"><button>Register client</button></Link></span></div>
    {error && <p className="err">{error}</p>}
    <div className="floor-grid">
      <div>
        <section className="card" aria-labelledby="floor-h">
          <div style={{ display: "flex", gap: 28, alignItems: "flex-end", marginBottom: 14 }}>
            <div><div className="headcount num">{d ? d.occupancy : <Bar w={72} h={64} />}</div><div className="headcount-label">members inside now</div></div>
            <div className="mute" style={{ paddingBottom: 4 }}>{d ? <>{d.todaysVisitors} visited today{d.staffInside ? ` · ${d.staffInside} staff on the floor` : ""}</> : <Bar w={190} />}</div>
          </div>
          {d && d.visits7 && <p className="mute" style={{ margin: "14px 0 0", fontSize: 12 }}>Visits, last 7 days</p>}
          {d && d.visits7 && <div className="wk" aria-label="Visits in the last 7 days">{(() => { const max = Math.max(1, ...d.visits7.map((v) => v.count));
            return d.visits7.map((v, i) => (<div key={v.day} className={"wk-col" + (i === 6 ? " today" : "")} title={`${v.count} visits`}>
              <b className="num">{v.count}</b><i style={{ height: `${Math.max(4, (v.count / max) * 56)}px` }} />
              <span>{new Date(v.day).toLocaleDateString("en-IN", { weekday: "short", timeZone: "UTC" })}</span></div>)); })()}</div>}
          <h2 id="floor-h">On the floor</h2>
          {!live ? <ListSkel /> : live.members.length === 0 ? <p className="empty">Nobody is checked in. The list fills as members scan at the door.</p> : (
            <ul className="roster">{live.members.map((s) => (<li key={s.id}>
              <span className="name"><Link href={`/staff/members/${s.person.id}`}>{s.person.fullName}</Link></span>
              {s.flags.map((f) => <span key={f} className="pill flag">{FLAG_TEXT[f] ?? f}</span>)}
              <span className="since num">in at {timeOf(s.checkInAt)}</span></li>))}</ul>)}
        </section>

        <section className="card" aria-labelledby="soon-h">
          <h2 id="soon-h">Ending soon</h2>
          {!d ? <ListSkel /> : (d.endingSoon ?? []).length === 0 ? <p className="empty">No memberships end in the next 7 days.</p> : (
            <ul className="roster">{(d.endingSoon ?? []).map((e) => { const left = Math.max(0, Math.round((new Date(e.endDate).getTime() - Date.now()) / 86400_000));
              return (<li key={e.subscriptionId}>
                <span className="name"><Link href={`/staff/members/${e.personId}`}>{e.name}</Link></span>
                <span className="code">{e.code ?? e.packageName}</span>
                <span className="since num">{left <= 0 ? "ends today" : left === 1 ? "tomorrow" : `in ${left} days`}</span></li>); })}</ul>)}
        </section>
      </div>

      <div>
        <section className="card" aria-labelledby="num-h">
          <h2 id="num-h">Money and memberships</h2>
          {d ? (() => {
            const m = d.memberships, tot = m.active + m.expiredLast30Days || 1, due = d.balancesDue.totalPaise, got = d.revenue.monthPaise, mt = got + due || 1;
            const pct = (n: number, t: number) => Math.min(100, Math.max(0, (n / t) * 100));
            return <Dial hot={hot} setHot={setHot} go={(h) => router.push(h)} rings={[
              { key: "floor", r: 62, title: "On the floor", big: String(d.occupancy), small: `of about ${cap}`, href: "/staff/attendance", segs: [{ pct: pct(d.occupancy, cap), color: "var(--accent)", label: "Inside" }] },
              { key: "members", r: 108, title: "Memberships", big: String(m.active), small: "active", href: "/staff/members", segs: [
                { pct: pct(m.active - m.expiringIn7Days, tot), color: "#6f8a6a", label: "Active" }, { pct: pct(m.expiringIn7Days, tot), color: "var(--accent)", label: "Ending" }, { pct: pct(m.expiredLast30Days, tot), color: "#a9442f", label: "Ended" }] },
              { key: "money", r: 154, title: "This month", big: money(got), small: due ? `${money(due)} still due` : "all paid up", href: "/staff/payments", segs: [
                { pct: pct(got, mt), color: "#7a5c1c", label: "Collected" }, { pct: pct(due, mt), color: "var(--accent)", label: "Due" }] },
            ]} />;
          })() : <div className="dial-skel"><Bar w={260} h={260} /></div>}
          <dl className="ledger">
            <div className={"lrow" + (hot === "money" ? " hot" : "")} onMouseEnter={() => setHot("money")} onMouseLeave={() => setHot(null)}><dt>Collected today</dt><dd className="num">{d ? money(d.revenue.todayPaise) : <Bar w={72} h={22} />}</dd></div>
            <div className={"lrow" + (hot === "money" ? " hot" : "")} onMouseEnter={() => setHot("money")} onMouseLeave={() => setHot(null)}><dt>Collected this month</dt><dd className="num">{d ? money(d.revenue.monthPaise) : <Bar w={72} h={22} />}</dd></div>
            <div className={"lrow" + (hot === "members" ? " hot" : "")} onMouseEnter={() => setHot("members")} onMouseLeave={() => setHot(null)}><dt><i className="sw" style={{ background: "#6f8a6a" }} />Active memberships</dt><dd className="num">{d ? d.memberships.active : <Bar w={72} h={22} />}</dd></div>
            <div className={"lrow" + (hot === "members" ? " hot" : "")} onMouseEnter={() => setHot("members")} onMouseLeave={() => setHot(null)}><dt><i className="sw" style={{ background: "var(--accent)" }} />Ending within 7 days</dt><dd className="num">{d ? d.memberships.expiringIn7Days : <Bar w={72} h={22} />}</dd></div>
            <div className={"lrow" + (hot === "members" ? " hot" : "")} onMouseEnter={() => setHot("members")} onMouseLeave={() => setHot(null)}><dt><i className="sw" style={{ background: "#a9442f" }} />Ended in the last 30 days</dt><dd className="num">{d ? d.memberships.expiredLast30Days : <Bar w={72} h={22} />}</dd></div>
          </dl>
        </section>
        <section className="card" aria-labelledby="bal-h">
          <h2 id="bal-h">Balances due{d?.balancesDue.count ? `: ${money(d.balancesDue.totalPaise)}` : ""}</h2>
          {!d ? <ListSkel /> : d.balancesDue.top.length === 0 ? <p className="empty">Everything is paid up.</p> : (
            <ul className="roster">{d.balancesDue.top.map((b) => (<li key={b.subscriptionId}>
              <span className="name"><Link href={`/staff/members/${b.personId}`}>{b.name}</Link><div className="mute">{b.packageName}</div></span>
              <span className="num">{money(b.duePaise)}</span></li>))}</ul>)}
          {d && d.balancesDue.count > 5 && <p style={{ margin: "12px 0 0" }}><Link className="seeall" href="/staff/balances">See all {d.balancesDue.count} →</Link></p>}
        </section>
        <section className="card" aria-labelledby="feed-h">
          <h2 id="feed-h">Latest scans</h2>
          {!feed ? <ListSkel /> : feed.length === 0 ? <p className="empty">No scans yet. Add the entrance device in Settings to start receiving them.</p> : (
            <ul className="roster">{feed.map((s) => (<li key={s.id}><span className="name num">{timeOf(s.scannedAt)}</span>
              <span className="mute">{s.processResult?.replace(/_/g, " ") ?? "waiting"}</span></li>))}</ul>)}
        </section>
      </div>
    </div></>);
}
