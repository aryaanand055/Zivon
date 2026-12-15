"use client";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { CharacterPreview } from "../../../../components/character-preview";
import { MonthGrid } from "../../../../components/month-grid";
import { api, errText } from "../../../../lib/api";
import { fmtDate } from "../../../../lib/member";

interface Card { level: number; xp: number; visits: number; streakWeeks: number; bestStreakWeeks: number }
interface P {
  friendshipId: string; name: string; look: Record<string, unknown>; level: number; xpIntoLevel: number; xpForNextLevel: number;
  achievements: { name: string; description: string; at: string }[]; compare: { me: Card; friend: Card };
  attendance: { monthDays: string[]; monthVisits: number } | null;
  measurements: { on: string; weightKg: number | null; bodyFatPct: number | null; waistCm: number | null } | null;
}
const ROWS: [string, keyof Card][] = [["Level", "level"], ["Total XP", "xp"], ["Visits", "visits"], ["Streak (weeks)", "streakWeeks"], ["Best streak", "bestStreakWeeks"]];

export default function FriendProfile() {
  const { id } = useParams<{ id: string }>(); const router = useRouter();
  const [p, setP] = useState<P | null>(null); const [err, setErr] = useState(""); const [anim, setAnim] = useState("idle");
  useEffect(() => { api<P>(`/me/friends/${id}`).then(setP).catch((e) => setErr(errText(e))); }, [id]);
  if (!p) return err ? <><p className="err">{err}</p><p><Link href="/member/friends">Back to friends</Link></p></> : <p className="mute">Loading…</p>;
  const month = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }).slice(0, 7), today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const unfriend = async () => { if (!confirm(`Remove ${p.name} from your friends?`)) return; try { await api(`/me/friends/requests/${p.friendshipId}`, "DELETE"); router.replace("/member/friends"); } catch (e) { setErr(errText(e)); } };
  return (<>
    <p style={{ margin: "0 0 8px" }}><Link href="/member/friends">← Friends</Link></p>
    <div className="m-split">
      <div>
        <div className="m-stage" onMouseEnter={() => setAnim("wave")} onMouseLeave={() => setAnim("idle")}><CharacterPreview look={p.look} anim={anim} height={300} /></div>
        <h1 style={{ marginBottom: 4 }}>{p.name}</h1>
        <div className="m-goal"><span>Level {p.level}, {p.xpIntoLevel} of {p.xpForNextLevel} XP</span><div className="bar"><i style={{ width: Math.min(100, Math.round((p.xpIntoLevel / p.xpForNextLevel) * 100)) + "%" }} /></div></div>
        <p><button className="ghost small" onClick={unfriend}>Remove friend</button></p>
        {err && <p className="err">{err}</p>}
      </div>
      <div>
        <div className="card"><h2>You and {p.name.split(" ")[0]}</h2>
          <table className="m-vs"><thead><tr><th /><th className="num">You</th><th className="num">{p.name.split(" ")[0]}</th></tr></thead><tbody>
            {ROWS.map(([l, k]) => { const a = p.compare.me[k], b = p.compare.friend[k]; return (<tr key={k}><td>{l}</td><td className={"num" + (a > b ? " lead" : "")}>{a}</td><td className={"num" + (b > a ? " lead" : "")}>{b}</td></tr>); })}</tbody></table>
        </div>
        <div className="card"><h2>Achievements</h2>
          {p.achievements.length === 0 ? <p className="empty">None yet.</p> : <ul className="m-list">{p.achievements.map((a) => <li key={a.name}><div className="t">{a.name}</div><div className="mute">{a.description} · {fmtDate(a.at)}</div></li>)}</ul>}
        </div>
        {p.attendance && <div className="card"><h2>This month</h2><p className="mute">{p.attendance.monthVisits} visits</p><MonthGrid month={month} visitDays={p.attendance.monthDays} today={today} small /></div>}
        {p.measurements && <div className="card"><h2>Latest measurements</h2><p className="mute">{fmtDate(p.measurements.on)}</p>
          <div className="m-nums">{p.measurements.weightKg != null && <div><b>{p.measurements.weightKg}</b><span>kg</span></div>}{p.measurements.bodyFatPct != null && <div><b>{p.measurements.bodyFatPct}</b><span>% body fat</span></div>}{p.measurements.waistCm != null && <div><b>{p.measurements.waistCm}</b><span>cm waist</span></div>}</div></div>}
      </div>
    </div>
  </>);
}
