"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api, errText, FLAG_TEXT, money, timeOf } from "../../lib/api";
import { Bar } from "../../components/skeleton";

interface Row { id: string; checkInAt: string; flags: string[]; person: { id: string; fullName: string; member: { memberCode: string } | null } }
interface Dash {
  occupancy: number; staffInside: number; todaysVisitors: number; flaggedCount: number; flagged: Row[];
  memberships: { active: number; expiringIn7Days: number; expiredLast30Days: number };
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
  const load = useCallback(async () => {
    try { const [a, b, c] = await Promise.all([api<Dash>("/dashboard"), api<Live>("/attendance/live"), api<Scan[]>("/attendance/feed?limit=8")]); setD(a); setLive(b); setFeed(c); setError(""); }
    catch (e) { setError(errText(e)); }
  }, []);
  useEffect(() => { load(); const t = setInterval(load, 15_000); return () => clearInterval(t); }, [load]);
  if (error && !d) return <p className="err">{error}</p>;

  const review = async (id: string) => { try { await api(`/attendance/sessions/${id}/review`, "POST", {}); load(); } catch (e) { setError(errText(e)); } };
  return (<>
    <div className="page-head"><h1>Today</h1>
      <span><Link href="/staff/members/new"><button>Register client</button></Link></span></div>
    {error && <p className="err">{error}</p>}
    <div className="floor-grid">
      <div>
        <section className="card" aria-labelledby="floor-h">
          <div style={{ display: "flex", gap: 28, alignItems: "flex-end", marginBottom: 14 }}>
            <div><div className="headcount num">{d ? d.occupancy : <Bar w={72} h={64} />}</div><div className="headcount-label">members inside now</div></div>
            <div className="mute" style={{ paddingBottom: 4 }}>{d ? <>{d.todaysVisitors} visited today{d.staffInside ? ` · ${d.staffInside} staff on the floor` : ""}</> : <Bar w={190} />}</div>
          </div>
          <h2 id="floor-h">On the floor</h2>
          {!live ? <ListSkel /> : live.members.length === 0 ? <p className="empty">Nobody is checked in. The list fills as members scan at the door.</p> : (
            <ul className="roster">{live.members.map((s) => (<li key={s.id}>
              <span className="name"><Link href={`/staff/members/${s.person.id}`}>{s.person.fullName}</Link></span>
              {s.flags.map((f) => <span key={f} className="pill flag">{FLAG_TEXT[f] ?? f}</span>)}
              <span className="since num">in at {timeOf(s.checkInAt)}</span></li>))}</ul>)}
        </section>

        <section className={"card" + (d?.flaggedCount ? " edge-flag" : "")} aria-labelledby="flag-h">
          <h2 id="flag-h">Scans to review{d?.flaggedCount ? ` (${d.flaggedCount})` : ""}</h2>
          {!d ? <ListSkel /> : d.flagged.length === 0 ? <p className="empty">Nothing to review. Scans outside opening hours, on holidays, or without an active membership show up here.</p> : (
            <ul className="roster">{d.flagged.map((s) => (<li key={s.id}>
              <span className="name"><Link href={`/staff/members/${s.person.id}`}>{s.person.fullName}</Link>
                <span className="mute num when"> · {new Date(s.checkInAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" })} {timeOf(s.checkInAt)}</span></span>
              {s.flags.map((f) => <span key={f} className="pill flag">{FLAG_TEXT[f] ?? f}</span>)}
              <button className="ghost small" onClick={() => review(s.id)}>Mark reviewed</button></li>))}</ul>)}
        </section>
      </div>

      <div>
        <section className="card" aria-labelledby="num-h">
          <h2 id="num-h">Money and memberships</h2>
          <dl className="ledger">
            <div><dt>Collected today</dt><dd className="num">{d ? money(d.revenue.todayPaise) : <Bar w={72} h={22} />}</dd></div>
            <div><dt>Collected this month</dt><dd className="num">{d ? money(d.revenue.monthPaise) : <Bar w={72} h={22} />}</dd></div>
            <div><dt>Active memberships</dt><dd className="num">{d ? d.memberships.active : <Bar w={72} h={22} />}</dd></div>
            <div><dt>Ending within 7 days</dt><dd className="num">{d ? d.memberships.expiringIn7Days : <Bar w={72} h={22} />}</dd></div>
            <div><dt>Ended in the last 30 days</dt><dd className="num">{d ? d.memberships.expiredLast30Days : <Bar w={72} h={22} />}</dd></div>
          </dl>
        </section>
        <section className="card" aria-labelledby="bal-h">
          <h2 id="bal-h">Balances due{d?.balancesDue.count ? `: ${money(d.balancesDue.totalPaise)}` : ""}</h2>
          {!d ? <ListSkel /> : d.balancesDue.top.length === 0 ? <p className="empty">Everything is paid up.</p> : (
            <ul className="roster">{d.balancesDue.top.map((b) => (<li key={b.subscriptionId}>
              <span className="name"><Link href={`/staff/members/${b.personId}`}>{b.name}</Link><div className="mute">{b.packageName}</div></span>
              <span className="num">{money(b.duePaise)}</span></li>))}</ul>)}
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
