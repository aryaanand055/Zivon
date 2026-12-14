"use client";
// Month at a glance: every day of the month, visited days filled in. Weeks run Monday to Sunday.
export function MonthGrid({ month, visitDays, today, small }: { month: string; visitDays: string[]; today: string; small?: boolean }) {
  const [y, m] = month.split("-").map(Number);
  const count = new Date(y, m, 0).getDate();
  const lead = (new Date(y, m - 1, 1).getDay() + 6) % 7;
  const set = new Set(visitDays);
  const cells = [...Array(lead).fill(null), ...Array.from({ length: count }, (_, i) => i + 1)];
  return (
    <div className={"m-month" + (small ? " small" : "")} role="img" aria-label={`${visitDays.length} visits in ${month}`}>
      <div className="head">{["M", "T", "W", "T", "F", "S", "S"].map((d, i) => <span key={i}>{d}</span>)}</div>
      <div className="grid">
        {cells.map((d, i) => {
          if (d == null) return <span key={i} className="d blank" />;
          const iso = `${month}-${String(d).padStart(2, "0")}`;
          return <span key={i} className={"d" + (set.has(iso) ? " in" : "") + (iso === today ? " today" : "")} title={iso}>{d}</span>;
        })}
      </div>
    </div>
  );
}
