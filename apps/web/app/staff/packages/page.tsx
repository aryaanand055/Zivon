"use client";
import { useCallback, useEffect, useState } from "react";
import { api, rupees } from "../../../lib/api";
import { TableSkel } from "../../../components/skeleton";
import { useUser } from "../../../lib/user-context";

interface Pkg { id: string; name: string; category: string; pricePaise: number; durationDays: number | null; sessionCount: number | null;
  consumesSessionOnVisit: boolean; requiresTrainer: boolean; gstRateBp: number | null; benefits: string | null; status: "active" | "archived";
  enrolled?: number; code?: string | null;
  rules?: { id: string; ruleType: string; otherPackage: { id: string; name: string } }[]; }
const RULES = ["coexists", "requires", "excludes", "replaces", "after_expiry"];
const blank = { name: "", code: "", category: "gym", price: "", durationDays: "", sessionCount: "", consumesSessionOnVisit: false, requiresTrainer: false, gstPct: "", benefits: "" };
const num = (s: string) => (s.trim() === "" ? null : Number(s));

export default function Packages() {
  const isAdmin = useUser().role === "ADMIN";
  const [list, setList] = useState<Pkg[] | null>(null);
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const [form, setForm] = useState(blank);
  const [detail, setDetail] = useState<Pkg | null>(null);
  const [rule, setRule] = useState({ ruleType: "requires", otherPackageId: "" });
  const [error, setError] = useState("");
  const load = useCallback(() => api<Pkg[]>("/packages").then(setList), []);
  useEffect(() => { load(); }, [load]);

  const guard = async (fn: () => Promise<unknown>) => { setError(""); try { await fn(); } catch (e) { setError(e instanceof Error ? e.message : "Failed"); } };

  function edit(p: Pkg) {
    setEditing(p.id); setError("");
    setForm({ name: p.name, code: p.code ?? "", category: p.category, price: String(p.pricePaise / 100), durationDays: p.durationDays?.toString() ?? "", sessionCount: p.sessionCount?.toString() ?? "",
      consumesSessionOnVisit: p.consumesSessionOnVisit, requiresTrainer: p.requiresTrainer, gstPct: p.gstRateBp == null ? "" : String(p.gstRateBp / 100), benefits: p.benefits ?? "" });
    api<Pkg>(`/packages/${p.id}`).then(setDetail);
  }
  const body = () => ({ name: form.name, code: form.code.trim() || null, category: form.category, pricePaise: Math.round(Number(form.price) * 100), durationDays: num(form.durationDays),
    sessionCount: num(form.sessionCount), consumesSessionOnVisit: form.consumesSessionOnVisit, requiresTrainer: form.requiresTrainer,
    gstRateBp: form.gstPct.trim() === "" ? null : Math.round(Number(form.gstPct) * 100), benefits: form.benefits || null });
  const save = (e: React.FormEvent) => { e.preventDefault(); guard(async () => {
    if (editing === "new") await api("/packages", "POST", body()); else await api(`/packages/${editing}`, "PATCH", body());
    setEditing(null); setDetail(null); await load(); }); };
  const setStatus = (p: Pkg, status: string) => guard(async () => { await api(`/packages/${p.id}`, "PATCH", { status }); await load(); });
  const f = (k: keyof typeof blank) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm({ ...form, [k]: e.target.type === "checkbox" ? (e.target as HTMLInputElement).checked : e.target.value });

  return (<>
    <div className="card">
      <div className="page-head" style={{ marginBottom: 20 }}><h1>Packages</h1>
      {isAdmin && <span><button onClick={() => { setEditing("new"); setForm(blank); setDetail(null); setError(""); }}>New package</button></span>}</div>
      {list === null ? <TableSkel head={["Name", "Price (incl. GST)", "Terms", "Enrolled now", "Status", ""]} rows={7} /> : <table><thead><tr><th>Name</th><th className="amt">Price (incl. GST)</th><th>Terms</th><th className="amt">Enrolled now</th><th>Status</th><th /></tr></thead><tbody>
        {list.map((p) => (<tr key={p.id}>
          <td>{p.code && <span className="code">{p.code}</span>}{p.name}<div className="mute">{p.category}{p.requiresTrainer ? " · trainer" : ""}</div></td>
          <td className="amt">{rupees(p.pricePaise)}</td>
          <td>{[p.durationDays && `${p.durationDays} days`, p.sessionCount && `${p.sessionCount} sessions${p.consumesSessionOnVisit ? " (per visit)" : ""}`].filter(Boolean).join(" + ")}</td>
          <td className="amt"><span className="enrolled"><b>{p.enrolled ?? 0}</b><span>{(p.enrolled ?? 0) === 1 ? "person" : "people"}</span></span></td>
          <td><span className={"pill" + (p.status === "active" ? "" : " off")}>{p.status}</span></td>
          <td>{isAdmin && <div className="acts"><button className="link" onClick={() => edit(p)}>Edit</button>
            <button className="link" onClick={() => setStatus(p, p.status === "active" ? "archived" : "active")}>{p.status === "active" ? "Archive" : "Restore"}</button></div>}</td>
        </tr>))}
      </tbody></table>}
      {list && list.length === 0 && <p className="mute">No packages yet.</p>}
    </div>

    {isAdmin && editing && (<form className="card" onSubmit={save}>
      <h2>{editing === "new" ? "New package" : "Edit package"}</h2>
      <p className="mute">Edits never change memberships that were already sold.</p>
      <div className="row">
        <div><label>Name</label><input value={form.name} onChange={f("name")} required /></div>
        <div><label>Short code</label><input value={form.code} onChange={f("code")} maxLength={12} style={{ width: "8em", textTransform: "uppercase" }} placeholder="e.g. G3+3" /></div>
        <div><label>Category (label)</label><input value={form.category} onChange={f("category")} /></div>
        <div><label>Price in ₹, GST included</label><input type="number" min="0" step="0.01" value={form.price} onChange={f("price")} required /></div>
        <div><label>GST % override (blank = studio default)</label><input type="number" min="0" max="28" step="0.01" value={form.gstPct} onChange={f("gstPct")} /></div>
        <div><label>Duration in days</label><input type="number" min="1" value={form.durationDays} onChange={f("durationDays")} /></div>
        <div><label>Session count</label><input type="number" min="1" value={form.sessionCount} onChange={f("sessionCount")} /></div>
      </div>
      <p className="mute">Set a duration, a session count, or both.</p>
      <label className="check"><input type="checkbox" checked={form.consumesSessionOnVisit} onChange={f("consumesSessionOnVisit")} />Each gym visit uses one session</label>
      <label className="check"><input type="checkbox" checked={form.requiresTrainer} onChange={f("requiresTrainer")} />Needs an assigned trainer</label>
      <label>Benefits</label><textarea rows={2} value={form.benefits} onChange={f("benefits")} />
      {error && <p className="err">{error}</p>}
      <p><button>Save</button>{" "}<button type="button" className="ghost" onClick={() => { setEditing(null); setDetail(null); }}>Cancel</button></p>

      {detail && editing !== "new" && (<>
        <h2>Compatibility rules</h2>
        {detail.rules?.map((r) => (<p key={r.id}>{r.ruleType.replace("_", " ")} → <strong>{r.otherPackage.name}</strong>{" "}
          <button type="button" className="ghost" onClick={() => guard(async () => { await api(`/packages/${detail.id}/rules/${r.id}`, "DELETE"); setDetail(await api(`/packages/${detail.id}`)); })}>Remove</button></p>))}
        <div className="row">
          <select value={rule.ruleType} onChange={(e) => setRule({ ...rule, ruleType: e.target.value })}>{RULES.map((r) => <option key={r} value={r}>{r.replace("_", " ")}</option>)}</select>
          <select value={rule.otherPackageId} onChange={(e) => setRule({ ...rule, otherPackageId: e.target.value })}>
            <option value="">Choose package…</option>{(list ?? []).filter((p) => p.id !== detail.id && p.status === "active").map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
        </div>
        <p><button type="button" className="ghost" disabled={!rule.otherPackageId} onClick={() => guard(async () => {
          await api(`/packages/${detail.id}/rules`, "POST", rule); setDetail(await api(`/packages/${detail.id}`)); })}>Add rule</button></p>
      </>)}
    </form>)}
    {!editing && error && <p className="err">{error}</p>}
  </>);
}
