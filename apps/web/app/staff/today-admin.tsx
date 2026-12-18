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
  hourly: number[];
  latest: { id: string; personId: string; name: string; checkInAt: string; checkOutAt: string | null }[];
  popular: { name: string; code: string | null; n: number }[];
  balancesDue: { count: number; totalPaise: number; top: { subscriptionId: string; personId: string; name: string; packageName: string; duePaise: number }[] };
  revenue: { todayPaise: number; monthPaise: number };
}

const ListSkel = () => <div role="status" aria-label="Loading">{[0, 1, 2].map((i) => <div key={i} style={{ padding: "12px 0", borderBottom: "1px solid var(--line)" }}><Bar w={`${55 - i * 8}%`} /></div>)}</div>;

export default function AdminToday() {
  const [d, setD] = useState<Dash | null>(null);
  const [error, setError] = useState("");
  const [cap, setCap] = useState(40);
  const [hot, setHot] = useState<RingKey | null>(null);
  const router = useRouter();
  useEffect(() => { api<{ capacity?: number }>("/settings").then((s) => { if (s.capacity) setCap(s.capacity); }).catch(() => {}); }, []);
  const load = useCallback(async () => {
    try { const a = await api<Dash>("/dashboard"); setD(a); setError(""); }
    catch (e) { setError(errText(e)); }
  }, []);
  useEffect(() => { load(); const t = setInterval(load, 15_000); return () => clearInterval(t); }, [load]);
  if (error && !d) return <p className="err">{error}</p>;

  const hrs = d?.hourly ?? [];
  const open = hrs.slice(5, 22), hmax = Math.max(1, ...open);
  const hh = (h: number) => (h === 0 || h === 12 ? 12 : h % 12) + (h < 12 ? "a" : "p");
  const peak = open.length ? open.indexOf(Math.max(...open)) + 5 : null;
  const m = d?.memberships;
  return (<>
    <div className="page-head"><h1>Today</h1>
      <span style={{ display: "flex", gap: 18, alignItems: "center" }}>{d?.flaggedCount ? <Link className="flagchip" href="/staff/attendance">{d.flaggedCount} {d.flaggedCount === 1 ? "scan" : "scans"} to review →</Link> : null}<Link href="/staff/members/new"><button>Register client</button></Link></span></div>
    {error && <p className="err">{error}</p>}
    <div className="hl-strip">
      <div><div className="lab">Inside now</div><div className="num hl-fig">{d ? d.occupancy : <Bar w={60} h={34} />}</div><div className="mute">{d ? `of about ${cap}` : <Bar w={80} />}</div></div>
      <div><div className="lab">Collected today</div><div className="num hl-fig">{d ? money(d.revenue.todayPaise) : <Bar w={110} h={34} />}</div><div className="mute">{d ? `${d.todaysVisitors} visited today` : <Bar w={90} />}</div></div>
      <div><div className="lab">Active memberships</div><div className="num hl-fig">{d ? m!.active : <Bar w={60} h={34} />}</div><div className="mute">{d ? `${m!.expiringIn7Days} ending this week` : <Bar w={110} />}</div></div>
      <div><div className="lab">Balance due</div><div className="num hl-fig">{d ? money(d.balancesDue.totalPaise) : <Bar w={120} h={34} />}</div><div className="mute">{d ? (d.balancesDue.count ? `${d.balancesDue.count} ${d.balancesDue.count === 1 ? "person" : "people"}, largest ${money(d.balancesDue.top[0]?.duePaise ?? 0)}` : "all paid up") : <Bar w={130} />}</div></div>
    </div>
    <div className="hl-mid">
      <section aria-labelledby="soon-h">
        <h2 id="soon-h">Ending soon</h2>
        {!d ? <ListSkel /> : (d.endingSoon ?? []).length === 0 ? <p className="empty">No memberships end in the next 7 days.</p> : (
          <ul className="roster">{d.endingSoon.map((e) => { const left = Math.max(0, Math.round((new Date(e.endDate).getTime() - Date.now()) / 86400_000));
            return (<li key={e.subscriptionId}>
              <span className="name"><Link href={`/staff/members/${e.personId}`}>{e.name}</Link></span>
              <span className="code">{e.code ?? e.packageName}</span>
              <span className="since num">{left <= 0 ? "ends today" : left === 1 ? "tomorrow" : `in ${left} days`}</span></li>); })}</ul>)}
      </section>
      <section aria-label="Floor, memberships and money">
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
      </section>
      <section aria-labelledby="hr-h">
        <h2 id="hr-h">This month by the hour</h2>
        <div className="hl-hours" aria-label="Visits this month by hour">
          {!d ? <Bar w="100%" h={300} /> : open.map((c, i) => (<div key={i} className={"hl-h" + (i + 5 === peak && c > 0 ? " peak" : "") + (i + 5 >= 12 && i + 5 < 16 ? " brk" : "")} title={`${c} visits at ${hh(i + 5)}`}>
            <i style={{ height: `${Math.max(2, (c / hmax) * 100)}%` }} /><span>{hh(i + 5)}</span></div>))}
        </div>
        {d && peak != null && open[peak - 5] > 0 && <p className="mute" style={{ margin: "8px 0 0", fontSize: 12 }}>Busiest at {hh(peak)}. The studio is closed 12 to 4.</p>}
      </section>
    </div>
    <div className="hl-bot">
      <section aria-labelledby="bal-h">
        <h2 id="bal-h">Balances due</h2>
        {!d ? <ListSkel /> : d.balancesDue.top.length === 0 ? <p className="empty">Everything is paid up.</p> : (
          <ul className="roster">{d.balancesDue.top.map((b) => (<li key={b.subscriptionId}>
            <span className="name"><Link href={`/staff/members/${b.personId}`}>{b.name}</Link></span>
            <span className="num">{money(b.duePaise)}</span></li>))}</ul>)}
        {d && d.balancesDue.count > 5 && <p style={{ margin: "12px 0 0" }}><Link className="seeall" href="/staff/balances">See all {d.balancesDue.count} →</Link></p>}
      </section>
      <section aria-labelledby="scan-h">
        <h2 id="scan-h">Latest scans</h2>
        {!d ? <ListSkel /> : (d.latest ?? []).length === 0 ? <p className="empty">No visits yet.</p> : (
          <ul className="roster">{d.latest.map((l) => (<li key={l.id}>
            <span className="name"><Link href={`/staff/members/${l.personId}`}>{l.name}</Link></span>
            <span className="since num">{l.checkOutAt ? `${timeOf(l.checkInAt)} to ${timeOf(l.checkOutAt)}` : `in at ${timeOf(l.checkInAt)}`}</span></li>))}</ul>)}
        {d && d.flaggedCount > 0 && <p style={{ margin: "12px 0 0" }}><Link className="flagchip" href="/staff/attendance">{d.flaggedCount} to review →</Link></p>}
      </section>
      <section aria-labelledby="pop-h">
        <h2 id="pop-h">Popular packages <span className="mute" style={{ fontSize: 12, fontWeight: 400 }}>last 3 months</span></h2>
        {!d ? <ListSkel /> : (d.popular ?? []).length === 0 ? <p className="empty">No memberships started in the last 3 months.</p> : (
          <ul className="roster">{d.popular.map((p) => (<li key={p.name}><span className="name">{p.name}</span>{p.code && <span className="code">{p.code}</span>}<span className="since num">{p.n}</span></li>))}</ul>)}
      </section>
    </div></>);
}
