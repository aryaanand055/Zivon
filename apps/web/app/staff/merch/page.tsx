"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { api, errText, money, rupeesToPaise } from "../../../lib/api";
import { PageSkel, TableSkel } from "../../../components/skeleton";
import { Pick, PriceTag, Stepper } from "../../../components/inputs";

interface Variant { id: string; sku: string; label: string; pricePaise: number; coinPrice: number | null; stock: number; lowStockAt: number; active: boolean }
interface Product { id: string; name: string; description: string | null; active: boolean; variants: Variant[] }
interface Order { id: string; label: string; kind: "coins" | "cash"; status: string; coins: number; totalPaise: number; createdAt: string; cancelReason: string | null; lines: { name: string; qty: number }[]; person: { id: string; fullName: string; phone: string; member: { memberCode: string } | null }; payment: { id: string; invoice: { invoiceNumber: string } | null } | null }
interface Hit { id: string; fullName: string; phone: string; memberCode?: string | null; kind?: string }
const STATUS_LABEL: Record<string, string> = { created: "New", preparing: "Preparing", ready: "Ready", collected: "Collected", cancelled: "Cancelled" };
const NEXT: Record<string, { to: string; label: string }[]> = { created: [{ to: "preparing", label: "Start preparing" }, { to: "ready", label: "Mark ready" }], preparing: [{ to: "ready", label: "Mark ready" }], ready: [{ to: "collected", label: "Handed over" }] };
const when = (iso: string) => new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

export default function MerchAdmin() {
  const [tab, setTab] = useState<"orders" | "stock" | "sale">("orders");
  const [products, setProducts] = useState<Product[]>([]); const [orders, setOrders] = useState<Order[]>([]); const [ready, setReady] = useState(false);
  const [show, setShow] = useState<"open" | "all">("open");
  const [msg, setMsg] = useState(""); const [err, setErr] = useState("");
  const load = useCallback(() => Promise.all([api("/merch/products"), api("/merch/orders")]).then(([p, o]) => { setProducts(p); setOrders(o); setReady(true); }).catch((e) => setErr(errText(e))), []);
  useEffect(() => { load(); }, [load]);
  const run = async (fn: () => Promise<unknown>, ok: string) => { setErr(""); setMsg(""); try { await fn(); setMsg(ok); await load(); return true; } catch (e) { setErr(errText(e)); return false; } };
  const low = products.flatMap((p) => p.variants.filter((v) => v.active && v.stock <= v.lowStockAt).map((v) => ({ p, v })));
  const openOrders = orders.filter((o) => ["created", "preparing", "ready"].includes(o.status));

  return (<>
    <div className="page-head"><h1>Merchandise</h1><span className="mute">{openOrders.length} open {openOrders.length === 1 ? "order" : "orders"}{low.length ? ` · ${low.length} low on stock` : ""}</span></div>
    {err && <p className="err">{err}</p>}{msg && <p className="ok">{msg}</p>}
    {low.length > 0 && <div className="card edge-flag"><strong>Low stock:</strong> {low.map(({ p, v }) => `${p.name} (${v.label}) ${v.stock}`).join(" · ")}</div>}
    <div className="tabs" role="tablist">
      {([["orders", "Orders"], ["sale", "Record sale"], ["stock", "Products & stock"]] as const).map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{l}</button>)}
    </div>
    {!ready ? <TableSkel head={["Order", "Member", "Items", "Paid with", "Status", ""]} rows={6} /> : <>{tab === "orders" && <Orders orders={show === "open" ? openOrders : orders} show={show} setShow={setShow} run={run} />}
    {tab === "sale" && <Sale products={products} run={run} />}
    {tab === "stock" && <Stock products={products} run={run} />}</>}
  </>);
}

type Run = (fn: () => Promise<unknown>, ok: string) => Promise<boolean>;

function Orders({ orders, show, setShow, run }: { orders: Order[]; show: string; setShow: (s: "open" | "all") => void; run: Run }) {
  const [cancel, setCancel] = useState<{ id: string; reason: string } | null>(null);
  return (<div className="card">
    <div className="page-head"><h2>Orders queue</h2><Pick aria-label="Which orders" value={show} onChange={(e) => setShow(e.target.value as "open" | "all")}><option value="open">Open orders</option><option value="all">All orders</option></Pick></div>
    {orders.length === 0 ? <p className="empty">Nothing here.</p> : (
      <table><thead><tr><th>Order</th><th>Member</th><th>Items</th><th>Paid with</th><th>Status</th><th /></tr></thead><tbody>
        {orders.map((o) => (<tr key={o.id}>
          <td><strong>{o.label}</strong><div className="mute">{when(o.createdAt)}</div></td>
          <td>{o.person.fullName}<div className="mute">{o.person.member?.memberCode ?? o.person.phone}</div></td>
          <td>{o.lines.map((l) => `${l.name}${l.qty > 1 ? ` × ${l.qty}` : ""}`).join(", ")}</td>
          <td className="num">{o.kind === "coins" ? `${o.coins} coins` : <>{money(o.totalPaise)}{o.payment?.invoice && <div className="mute">{o.payment.invoice.invoiceNumber}</div>}</>}</td>
          <td><span className={`pill ${o.status === "cancelled" ? "bad" : o.status === "ready" ? "flag" : o.status === "collected" ? "" : "off"}`}>{STATUS_LABEL[o.status]}</span>{o.cancelReason && <div className="mute">{o.cancelReason}</div>}</td>
          <td style={{ whiteSpace: "nowrap" }}>
            {(NEXT[o.status] ?? []).map((n) => <button key={n.to} className="small" style={{ marginRight: 6 }} onClick={() => run(() => api(`/merch/orders/${o.id}/status`, "POST", { status: n.to }), `${o.label}: ${n.label.toLowerCase()}`)}>{n.label}</button>)}
            {["created", "preparing", "ready"].includes(o.status) && <button className="ghost small" onClick={() => setCancel({ id: o.id, reason: "" })}>Cancel</button>}
          </td></tr>))}
      </tbody></table>)}
    {cancel && (<div className="m-modal" role="dialog" aria-modal="true" aria-label="Cancel order"><div className="card">
      <h2>Cancel this order?</h2><p>Stock goes back on the shelf and any coins are returned to the member.</p>
      <label htmlFor="cr">Reason</label><input id="cr" value={cancel.reason} onChange={(e) => setCancel({ ...cancel, reason: e.target.value })} />
      <p style={{ display: "flex", gap: 8 }}><button disabled={cancel.reason.trim().length < 3} onClick={async () => { if (await run(() => api(`/merch/orders/${cancel.id}/cancel`, "POST", { reason: cancel.reason }), "Order cancelled")) setCancel(null); }}>Cancel order</button><button className="ghost" onClick={() => setCancel(null)}>Keep it</button></p>
    </div></div>)}
  </div>);
}

function Sale({ products, run }: { products: Product[]; run: Run }) {
  const [q, setQ] = useState(""); const [hits, setHits] = useState<Hit[]>([]); const [who, setWho] = useState<Hit | null>(null);
  const [cart, setCart] = useState<Record<string, number>>({}); const [method, setMethod] = useState("cash"); const [ref, setRef] = useState("");
  const [done, setDone] = useState<{ label: string; invoiceNumber: string; paymentId: string; totalPaise: number; hsnMissing: boolean; gstinMissing: boolean } | null>(null);
  useEffect(() => { if (q.length < 2 || who) return setHits([]); const t = setTimeout(() => api<Hit[]>(`/people?q=${encodeURIComponent(q)}`).then((r) => setHits(r.filter((x) => x.kind !== "staff"))).catch(() => setHits([])), 250); return () => clearTimeout(t); }, [q, who]);
  const flat = useMemo(() => products.filter((p) => p.active).flatMap((p) => p.variants.filter((v) => v.active).map((v) => ({ p, v }))), [products]);
  const lines = flat.filter(({ v }) => cart[v.id]); const total = lines.reduce((t, { v }) => t + v.pricePaise * cart[v.id], 0);
  const set = (id: string, n: number) => setCart((c) => { const x = { ...c }; if (n <= 0) delete x[id]; else x[id] = n; return x; });
  const submit = async () => {
    let res: any;
    const ok = await run(async () => { res = await api("/merch/sales", "POST", { personId: who!.id, items: lines.map(({ v }) => ({ variantId: v.id, qty: cart[v.id] })), method, reference: ref.trim() || undefined }); }, "Sale recorded");
    if (ok) { setDone(res); setCart({}); setWho(null); setQ(""); setRef(""); }
  };
  return (<div className="card">
    <h2>Record sale</h2>
    <p className="mute">Money is taken at the desk. This creates the order, the payment and the GST receipt in one go.</p>
    {done && <div className="card edge-court"><strong>{done.label} recorded: {money(done.totalPaise)}</strong> · receipt {done.invoiceNumber} · <a href={`/api/payments/${done.paymentId}/invoice.pdf`} target="_blank" rel="noreferrer">Open receipt</a>
      {(done.gstinMissing || done.hsnMissing) && <div className="mute">{done.gstinMissing && "Studio GSTIN isn't set. "}{done.hsnMissing && "Merchandise HSN code isn't set. "}Add them in Settings so receipts are complete.</div>}</div>}
    <label htmlFor="who">Member</label>
    {who ? <p><strong>{who.fullName}</strong> <span className="mute">{who.memberCode ?? who.phone}</span> <button className="ghost small" onClick={() => setWho(null)}>Change</button></p> : (<>
      <input id="who" placeholder="Name, phone or member ID" value={q} onChange={(e) => setQ(e.target.value)} />
      {hits.length > 0 && <ul className="m-list">{hits.slice(0, 6).map((h) => <li key={h.id}><button className="ghost small" onClick={() => setWho(h)}>{h.fullName} · {h.memberCode ?? h.phone}</button></li>)}</ul>}</>)}
    <h3 style={{ marginTop: 16 }}>Items</h3>
    {flat.length === 0 ? <p className="empty">Add products first.</p> : (
      <table><thead><tr><th>Item</th><th>SKU</th><th>Price</th><th>In stock</th><th>Qty</th></tr></thead><tbody>
        {flat.map(({ p, v }) => (<tr key={v.id}><td>{p.name} <span className="mute">{v.label}</span></td><td className="mute">{v.sku}</td><td className="num">{money(v.pricePaise)}</td><td className="num">{v.stock}</td>
          <td><input aria-label={`Quantity of ${p.name} ${v.label}`} type="number" min={0} max={v.stock} style={{ width: 70 }} disabled={v.stock === 0} value={cart[v.id] ?? ""} onChange={(e) => set(v.id, Math.min(+e.target.value, v.stock))} /></td></tr>))}
      </tbody></table>)}
    <div className="row" style={{ marginTop: 14 }}>
      <div><label htmlFor="pm">Paid by</label><Pick id="pm" value={method} onChange={(e) => setMethod(e.target.value)}>{["cash", "upi", "card", "bank", "other"].map((m) => <option key={m} value={m}>{m.toUpperCase() === "UPI" ? "UPI" : m[0].toUpperCase() + m.slice(1)}</option>)}</Pick></div>
      <div><label htmlFor="rf">Reference (optional)</label><input id="rf" value={ref} onChange={(e) => setRef(e.target.value)} /></div>
    </div>
    <p style={{ display: "flex", gap: 14, alignItems: "center" }}><button disabled={!who || lines.length === 0} onClick={submit}>Record sale</button><strong className="num">Total {money(total)}</strong><span className="mute">GST included</span></p>
  </div>);
}

function Stock({ products, run }: { products: Product[]; run: Run }) {
  const blank = { name: "", description: "", sku: "", label: "", price: "", coins: "", stock: "0", low: "3" };
  const [f, setF] = useState(blank);
  const [adj, setAdj] = useState<{ v: Variant; delta: string; kind: "restock" | "adjust"; note: string } | null>(null);
  const [hist, setHist] = useState<{ v: Variant; rows: any[] } | null>(null);
  const [addTo, setAddTo] = useState<string | null>(null);
  const [rows, setRows] = useState<{ label: string; sku: string; stock: string }[]>([]);
  const [custom, setCustom] = useState("");
  const SIZES = ["One size", "XS", "S", "M", "L", "XL", "XXL"];
  const has = (l: string) => rows.some((r) => r.label === l);
  const toggle = (l: string) => setRows(has(l) ? rows.filter((r) => r.label !== l) : [...rows, { label: l, sku: "", stock: "0" }]);
  const setRow = (l: string, k: "sku" | "stock", v: string) => setRows(rows.map((r) => (r.label === l ? { ...r, [k]: v } : r)));
  const skuOf = (r: { label: string; sku: string }) => r.sku.trim() || `${f.sku.trim()}-${r.label.toUpperCase().replace(/[^A-Z0-9]+/g, "")}`;
  const body = (r: { label: string; sku: string; stock: string }) => ({ sku: skuOf(r), label: r.label, pricePaise: rupeesToPaise(f.price), coinPrice: f.coins ? +f.coins : null, stock: +r.stock || 0, lowStockAt: +f.low || 0 });
  const done = () => { setF(blank); setRows([]); setCustom(""); setAddTo(null); };
  const create = async () => {
    const ok = addTo
      ? await run(async () => { for (const r of rows) await api(`/merch/products/${addTo}/variants`, "POST", body(r)); }, rows.length > 1 ? "Sizes added" : "Size added")
      : await run(() => api("/merch/products", "POST", { name: f.name.trim(), description: f.description.trim() || null, variants: rows.map(body) }), "Product added");
    if (ok) done();
  };
  const valid = (addTo || f.name.trim().length >= 2) && f.sku.trim().length >= 2 && rows.length > 0 && rows.every((r) => skuOf(r).length >= 2) && f.price && Number(f.price) >= 0;
  const target = products.find((p) => p.id === addTo);
  return (<>
    <div className="card">
      <h2>{addTo ? `Add sizes to ${target?.name ?? "product"}` : "New product"}</h2>
      <PriceTag nameId="pn" priceId="vp" nameLabel="Product name" name={addTo ? target?.name ?? "" : f.name} onName={(v) => { if (!addTo) setF({ ...f, name: v }); }} price={f.price} onPrice={(v) => setF({ ...f, price: v })} />
      <div className="row">
        {!addTo && <div><label htmlFor="pd">Description (optional)</label><input id="pd" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></div>}
        <div><label htmlFor="vs">SKU prefix</label><input id="vs" placeholder="TEE" value={f.sku} onChange={(e) => setF({ ...f, sku: e.target.value })} /></div>
        <div><label htmlFor="vc">Coin price (blank = desk only)</label><Stepper id="vc" min={1} value={f.coins} onChange={(e) => setF({ ...f, coins: e.target.value })} /></div>
        <div><label htmlFor="vw">Warn when a size is at or under</label><Stepper id="vw" min={0} value={f.low} onChange={(e) => setF({ ...f, low: e.target.value })} /></div>
      </div>
      <label>Sizes or colours</label>
      <div className="tiles">
        {SIZES.map((l) => <button type="button" key={l} className={has(l) ? "on" : ""} onClick={() => toggle(l)}>{l}</button>)}
        {rows.filter((r) => !SIZES.includes(r.label)).map((r) => <button type="button" key={r.label} className="on" onClick={() => toggle(r.label)}>{r.label} ×</button>)}
        <span className="addtile"><input aria-label="Another size or colour" placeholder="Other, e.g. Black" value={custom} onChange={(e) => setCustom(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); const l = custom.trim(); if (l && !has(l)) setRows([...rows, { label: l, sku: "", stock: "0" }]); setCustom(""); } }} /></span>
      </div>
      {rows.length > 0 && (<div className="sizes">
        <div className="sz-h"><span>Option</span><span>SKU</span><span>{addTo ? "Stock" : "Opening stock"}</span></div>
        {rows.map((r) => (<div className="sz" key={r.label}><strong>{r.label}</strong>
          <input aria-label={`SKU for ${r.label}`} placeholder={f.sku.trim() ? skuOf(r) : "SKU"} value={r.sku} onChange={(e) => setRow(r.label, "sku", e.target.value)} />
          <Stepper aria-label={`Stock of ${r.label}`} min={0} value={r.stock} onChange={(e) => setRow(r.label, "stock", e.target.value)} /></div>))}
      </div>)}
      <p style={{ display: "flex", gap: 8 }}><button disabled={!valid} onClick={create}>{addTo ? "Add to product" : "Add product"}</button>{addTo && <button className="ghost" onClick={done}>Cancel</button>}</p>
    </div>
    {products.map((p) => (<div className="card" key={p.id} style={{ opacity: p.active ? 1 : .6 }}>
      <div className="page-head"><h2>{p.name}{!p.active && <> <span className="pill off">Off</span></>}</h2>
        <span><button className="ghost small" onClick={() => { setAddTo(p.id); window.scrollTo({ top: 0, behavior: "smooth" }); }}>Add sizes</button> <button className="ghost small" onClick={() => run(() => api(`/merch/products/${p.id}`, "PATCH", { active: !p.active }), p.active ? "Product turned off" : "Product turned on")}>{p.active ? "Turn off" : "Turn on"}</button></span></div>
      <table><thead><tr><th>SKU</th><th>Option</th><th>Price</th><th>Coins</th><th>Stock</th><th /></tr></thead><tbody>
        {p.variants.map((v) => (<tr key={v.id} style={{ opacity: v.active ? 1 : .55 }}>
          <td className="mute">{v.sku}</td><td>{v.label}</td><td className="num">{money(v.pricePaise)}</td><td className="num">{v.coinPrice ?? "—"}</td>
          <td className="num"><strong>{v.stock}</strong> {v.stock <= v.lowStockAt && <span className="pill flag">{v.stock === 0 ? "Out" : "Low"}</span>}</td>
          <td style={{ whiteSpace: "nowrap" }}>
            <button className="small" onClick={() => setAdj({ v, delta: "", kind: "restock", note: "" })}>Stock</button>{" "}
            <button className="ghost small" onClick={async () => setHist({ v, rows: await api(`/merch/variants/${v.id}/movements`) })}>History</button>{" "}
            <button className="ghost small" onClick={() => run(() => api(`/merch/variants/${v.id}`, "PATCH", { active: !v.active }), v.active ? "Option turned off" : "Option turned on")}>{v.active ? "Turn off" : "Turn on"}</button></td></tr>))}
      </tbody></table>
    </div>))}
    {adj && (<div className="m-modal" role="dialog" aria-modal="true" aria-label="Change stock"><div className="card">
      <h2>Stock: {adj.v.sku}</h2><p className="mute">Now {adj.v.stock} on the shelf.</p>
      <label htmlFor="ak">What happened</label><Pick id="ak" value={adj.kind} onChange={(e) => setAdj({ ...adj, kind: e.target.value as "restock" | "adjust" })}><option value="restock">New stock arrived (+)</option><option value="adjust">Correct a count (+ or −)</option></Pick>
      <label htmlFor="ad">Change (use − to remove)</label><Stepper id="ad"  value={adj.delta} onChange={(e) => setAdj({ ...adj, delta: e.target.value })} />
      <label htmlFor="an">Note (optional)</label><input id="an" value={adj.note} onChange={(e) => setAdj({ ...adj, note: e.target.value })} />
      <p style={{ display: "flex", gap: 8 }}><button disabled={!+adj.delta} onClick={async () => { if (await run(() => api(`/merch/variants/${adj.v.id}/stock`, "POST", { delta: +adj.delta, kind: adj.kind, note: adj.note.trim() || undefined }), "Stock updated")) setAdj(null); }}>Save</button><button className="ghost" onClick={() => setAdj(null)}>Close</button></p>
    </div></div>)}
    {hist && (<div className="m-modal" role="dialog" aria-modal="true" aria-label="Stock history"><div className="card" style={{ maxWidth: 520 }}>
      <h2>History: {hist.v.sku}</h2>
      {hist.rows.length === 0 ? <p className="empty">No movements.</p> : <table><thead><tr><th>When</th><th>Kind</th><th>Change</th><th>Note</th></tr></thead><tbody>{hist.rows.map((r) => <tr key={r.id}><td>{when(r.createdAt)}</td><td>{r.kind}</td><td className="num">{r.delta > 0 ? "+" : ""}{r.delta}</td><td className="mute">{r.note ?? ""}</td></tr>)}</tbody></table>}
      <p><button className="ghost" onClick={() => setHist(null)}>Close</button></p>
    </div></div>)}
  </>);
}
