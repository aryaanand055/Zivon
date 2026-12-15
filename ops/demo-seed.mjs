// DEVELOPMENT ONLY: fills an empty database with demo members, packages, payments and scans so every screen has something to show.
// Usage: node ops/demo-seed.mjs [baseUrl] <admin login> <admin password> [newPassword]
// If the admin must still change the default password, it is changed to newPassword (default Demo-Pass-1234).
const [base = "http://localhost:4000", ident, pw, newPw = "Demo-Pass-1234"] = process.argv.slice(2);
let cookie = "";
const call = async (method, path, body) => {
  const r = await fetch(base + path, { method, headers: { "content-type": "application/json", cookie }, body: body ? JSON.stringify(body) : undefined });
  const set = r.headers.getSetCookie?.() ?? [];
  if (set.length) cookie = [...new Map([...cookie.split("; ").filter(Boolean), ...set.map((c) => c.split(";")[0])].map((c) => [c.split("=")[0], c])).values()].join("; ");
  const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t; }
  if (!r.ok) throw new Error(`${method} ${path} ${r.status} ${t.slice(0, 200)}`);
  return j;
};
let login = await call("POST", "/api/auth/login", { identifier: ident, password: pw });
let activePw = pw;
if (JSON.stringify(login).includes('"mustChangePassword":true')) {
  await call("POST", "/api/auth/change-password", { currentPassword: pw, newPassword: newPw }); activePw = newPw;
  login = await call("POST", "/api/auth/login", { identifier: ident, password: newPw });
}
console.log("admin ready");
const pk = {};
for (const p of [
  { name: "Gym Monthly", pricePaise: 150000, durationDays: 30, benefits: "Full gym access" },
  { name: "Gym Quarterly", pricePaise: 400000, durationDays: 90, benefits: "Full gym access, 3 months" },
  { name: "Gym Annual", pricePaise: 1200000, durationDays: 365, benefits: "Full gym access, best value" },
  { name: "PT 12 Sessions", category: "pt", pricePaise: 1800000, sessionCount: 12, consumesSessionOnVisit: true, requiresTrainer: true, benefits: "12 personal training sessions" },
]) pk[p.name] = await call("POST", "/api/packages", p);
const names = ["Aarav Kumar", "Diya Raman", "Karthik Subramanian", "Meera Nair", "Rohan Iyer", "Sneha Pillai", "Vikram Reddy", "Ananya Das", "Harish Babu", "Priya Menon", "Naveen Raj", "Lakshmi Devi"];
const members = [];
for (const [i, fullName] of names.entries()) {
  const m = await call("POST", "/api/people/members", { fullName, phone: `90000000${String(i + 10)}`, email: `member${i}@example.com`, dob: `199${i % 10}-0${(i % 9) + 1}-1${i % 9}`, biometricConsent: true, deviceUserId: String(100 + i) });
  members.push(m);
}
const plan = ["Gym Monthly", "Gym Quarterly", "Gym Annual", "Gym Monthly", "Gym Quarterly", "Gym Annual", "Gym Monthly", "Gym Quarterly", "Gym Monthly", "Gym Annual", "Gym Quarterly", "Gym Monthly"];
for (const [i, m] of members.entries()) {
  const sub = await call("POST", "/api/subscriptions", { personId: m.id, packageId: pk[plan[i]].id });
  const price = pk[plan[i]].pricePaise;
  if (i < 9) await call("POST", "/api/payments", { subscriptionId: sub.id, amountPaise: i === 7 ? Math.round(price / 2) : price, method: ["cash", "upi", "card"][i % 3] });
}
// Register the device and send a day of scans (device clock is IST).
await call("POST", "/api/devices", { serialNumber: "DEMO0001", name: "Entrance (demo)" }).catch(() => {});
const ist = new Date(Date.now() + 5.5 * 3600_000);
const day = ist.toISOString().slice(0, 10);
const nowMin = ist.getUTCHours() * 60 + ist.getUTCMinutes();
const fmt = (min) => `${day} ${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}:00`;
const lines = [];
for (let i = 0; i < 9; i++) { const t = Math.max(1, nowMin - 120 + i * 9); if (t < nowMin) lines.push(`${100 + i}\t${fmt(t)}\t0\t${i % 3 ? 1 : 15}\t0\t0`); }
for (let i = 0; i < 3; i++) { const t = Math.max(2, nowMin - 60 + i * 10); if (t < nowMin) lines.push(`${100 + i}\t${fmt(t)}\t1\t1\t0\t0`); }
await fetch(`${base}/iclock/cdata?SN=DEMO0001&table=ATTLOG&Stamp=1`, { method: "POST", headers: { "content-type": "text/plain" }, body: lines.join("\n") + "\n" });
console.log(`seeded ${members.length} members, ${Object.keys(pk).length} packages, ${lines.length} scans. Login: ${ident} / ${newPw}; members use phone 90000000NN with password ZIVON + last 4 digits of phone.`);
