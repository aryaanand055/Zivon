"use client";
import { useEffect, useState } from "react";
import { api, errText } from "../../../lib/api";
import { PageSkel, TableSkel } from "../../../components/skeleton";
import { Pick, Stepper } from "../../../components/inputs";

interface Step { at: number; xp: number; coins: number }
interface Rule { code: string; label: string; xp: number; coins: number; config: any }
interface Ach { id: string; code: string; name: string; description: string; ruleType: string; threshold: number; active: boolean }
const TYPES: [string, string][] = [["visits", "Total visits"], ["streak_weeks", "Streak weeks"], ["level", "Level"]];

function RuleCard({ rule, onSaved }: { rule: Rule; onSaved: () => void }) {
  const [xp, setXp] = useState(String(rule.xp)); const [coins, setCoins] = useState(String(rule.coins));
  const [cfg, setCfg] = useState<any>(rule.config);
  const [msg, setMsg] = useState(""); const [err, setErr] = useState("");
  const steps: Step[] | null = cfg?.steps ?? null;
  const save = async () => {
    setErr(""); setMsg("");
    try { await api(`/rewards/rules/${rule.code}`, "PUT", { xp: +xp, coins: +coins, config: cfg ?? undefined }); setMsg("Saved. Applies to what members earn from now on."); onSaved(); } catch (e) { setErr(errText(e)); }
  };
  const setStep = (i: number, k: keyof Step, v: string) => setCfg({ ...cfg, steps: steps!.map((s, j) => (j === i ? { ...s, [k]: +v } : s)) });
  return (<div className="card">
    <h2>{rule.label}</h2>
    {!steps && !cfg && (<p className="sent">Each time, a member earns <input type="number" min={0} aria-label="XP" value={xp} onChange={(e) => setXp(e.target.value)} /> XP and <input type="number" min={0} aria-label="Coins" value={coins} onChange={(e) => setCoins(e.target.value)} /> coins.</p>)}
    {cfg && !steps && (<p className="sent">When a member visits on <input type="number" min={1} max={7} aria-label="Visit days needed each week" value={cfg.targetDays} onChange={(e) => setCfg({ ...cfg, targetDays: +e.target.value })} /> days in a week, they earn <input type="number" min={0} aria-label="XP" value={xp} onChange={(e) => setXp(e.target.value)} /> XP and <input type="number" min={0} aria-label="Coins" value={coins} onChange={(e) => setCoins(e.target.value)} /> coins.
      A missed day is covered by up to <input type="number" min={0} max={4} aria-label="Freezes per week" value={cfg.freezes} onChange={(e) => setCfg({ ...cfg, freezes: +e.target.value })} /> freezes each week.</p>)}
    {steps && (<table><thead><tr><th>Reached (visits)</th><th>XP</th><th>Coins</th><th /></tr></thead><tbody>
      {steps.map((s, i) => (<tr key={i}><td><input type="number" min={1} value={s.at} onChange={(e) => setStep(i, "at", e.target.value)} aria-label="Reached" /></td>
        <td><input type="number" min={0} value={s.xp} onChange={(e) => setStep(i, "xp", e.target.value)} aria-label="XP" /></td>
        <td><input type="number" min={0} value={s.coins} onChange={(e) => setStep(i, "coins", e.target.value)} aria-label="Coins" /></td>
        <td><button className="link bad" onClick={() => setCfg({ ...cfg, steps: steps.filter((_, j) => j !== i) })}>Remove</button></td></tr>))}</tbody></table>)}
    {steps && <p><button className="ghost small" onClick={() => setCfg({ ...cfg, steps: [...steps, { at: (steps[steps.length - 1]?.at ?? 0) + 10, xp: 0, coins: 0 }] })}>Add a step</button></p>}
    <p><button onClick={save}>Save</button></p>
    {err && <p className="err">{err}</p>}{msg && <p className="ok">{msg}</p>}
  </div>);
}

export default function RewardsSettings() {
  const [rules, setRules] = useState<Rule[] | null>(null);
  const [ach, setAch] = useState<Ach[] | null>(null);
  const [n, setN] = useState({ name: "", description: "", ruleType: "visits", threshold: "10" });
  const [err, setErr] = useState("");
  const load = () => Promise.all([api("/rewards/rules"), api("/rewards/achievements")]).then(([r, a]) => { setRules(r); setAch(a); }).catch((e) => setErr(errText(e)));
  useEffect(() => { load(); }, []);
  const patch = async (id: string, body: object) => { setErr(""); try { await api(`/rewards/achievements/${id}`, "PATCH", body); load(); } catch (e) { setErr(errText(e)); } };
  const add = async () => { setErr(""); try { await api("/rewards/achievements", "POST", { ...n, threshold: +n.threshold }); setN({ name: "", description: "", ruleType: "visits", threshold: "10" }); load(); } catch (e) { setErr(errText(e)); } };
  return (<>
    <div className="page-head"><h1>Rewards settings</h1></div>
    <p className="mute">Only the first check-in of a day earns anything, and only with an active membership. Weeks run Monday to Sunday; level L needs 50 × L × (L − 1) XP in total. Changes apply from now on and never rewrite what members already earned.</p>
    {err && <p className="err">{err}</p>}
    {rules === null ? <PageSkel blocks={2} rows={3} cols={4} /> : rules.map((r) => <RuleCard key={r.code + JSON.stringify(r.config) + r.xp + r.coins} rule={r} onSaved={load} />)}
    <div className="card">
      <h2>Achievements</h2>
      <table><thead><tr><th>Name</th><th>Earned by</th><th /></tr></thead><tbody>
        {(ach ?? []).map((a) => (<tr key={a.id}><td><strong>{a.name}</strong><div className="mute">{a.description}</div></td>
          <td>{a.threshold} {TYPES.find((t) => t[0] === a.ruleType)?.[1].toLowerCase()}</td>
          <td><button className="link" onClick={() => patch(a.id, { active: !a.active })}>{a.active ? "Turn off" : "Turn on"}</button></td></tr>))}</tbody></table>
      <h3 style={{ marginTop: 20 }}>New achievement</h3>
      <div className="row"><div><label htmlFor="an">Name</label><input id="an" value={n.name} onChange={(e) => setN({ ...n, name: e.target.value })} /></div>
        <div><label htmlFor="ad">Description</label><input id="ad" value={n.description} onChange={(e) => setN({ ...n, description: e.target.value })} /></div>
        <div><label htmlFor="at">Earned by</label><Pick id="at" value={n.ruleType} onChange={(e) => setN({ ...n, ruleType: e.target.value })}>{TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Pick></div>
        <div><label htmlFor="ath">Number needed</label><Stepper id="ath"  min={1} value={n.threshold} onChange={(e) => setN({ ...n, threshold: e.target.value })} /></div></div>
      <p><button onClick={add} disabled={n.name.trim().length < 2 || n.description.trim().length < 2}>Add achievement</button></p>
    </div>
  </>);
}
