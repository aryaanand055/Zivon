// Small line icons for the staff menu: one size, one stroke, colour from the text.
const P: Record<string, string> = {
  today: "M3 11.5 12 4l9 7.5M5.5 10v9.5h13V10M10 19.5v-5h4v5",
  members: "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM2.5 20c.6-3.4 3.2-5.5 6.5-5.5s5.9 2.1 6.5 5.5M16 4.3a3.5 3.5 0 0 1 0 6.4M18 14.8c1.8.7 3 2.3 3.5 5.2",
  attendance: "M4 6h16v14H4zM4 10h16M8 3.5v5M16 3.5v5M9 15l2 2 4-4",
  payments: "M3.5 7h17v12h-17zM3.5 7l2-3h13l2 3M16 13h2.5",
  packages: "M12 3 20.5 7.5v9L12 21 3.5 16.5v-9zM3.5 7.5 12 12l8.5-4.5M12 12v9",
  merch: "M5 8h14l-1 12H6zM9 8V6.5a3 3 0 0 1 6 0V8",
  reports: "M4 20V10M10 20V4M16 20v-7M21 20H3",
  announce: "M4 10v4h3l7 4V6L7 10zM17.5 9.5a4 4 0 0 1 0 5",
  rewards: "M12 14a5.5 5.5 0 1 0 0-11 5.5 5.5 0 0 0 0 11ZM8.5 13 7 21l5-3 5 3-1.5-8",
  store: "M4 9.5 5.5 4h13L20 9.5M4 9.5c0 1.4 1.1 2.5 2.5 2.5S9 10.9 9 9.5c0 1.4 1.1 2.5 3 2.5s3-1.1 3-2.5c0 1.4 1.1 2.5 2.5 2.5s2.5-1.1 2.5-2.5M5.5 12v8h13v-8M10 20v-4h4v4",
  challenges: "M7 4h10v4a5 5 0 0 1-10 0zM7 6H4v1.5A3 3 0 0 0 7 10.5M17 6h3v1.5a3 3 0 0 1-3 3M12 13v4M8.5 20.5h7M10 17h4",
  team: "M12 12a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM5 20c.7-3.6 3.4-5.5 7-5.5s6.3 1.9 7 5.5",
  settings: "M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM19 12a7 7 0 0 0-.1-1.2l2-1.5-2-3.4-2.3.9a7 7 0 0 0-2-1.2L14.2 3h-4l-.4 2.6a7 7 0 0 0-2 1.2l-2.3-.9-2 3.4 2 1.5a7 7 0 0 0 0 2.4l-2 1.5 2 3.4 2.3-.9a7 7 0 0 0 2 1.2l.4 2.6h4l.4-2.6a7 7 0 0 0 2-1.2l2.3.9 2-3.4-2-1.5c.1-.4.1-.8.1-1.2Z",
  desk: "M3 9h18v3H3zM5 12v8M19 12v8M9 9V5.5h6V9",
  money: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM9 8.5h6M9 12h6M10 8.5c3.5 0 3.5 6 0 6l4 3",
  community: "M12 20s-7-4.2-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.8-7 10-7 10Z",
  studio: "M4 20V8l8-4 8 4v12M4 20h16M9 20v-5h6v5M9 10.5h.01M15 10.5h.01",
  logout: "M14 4h5v16h-5M10 8l-4 4 4 4M6 12h10",
};
export function Ic({ n, size = 18 }: { n: string; size?: number }) {
  return (<svg className="ic" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={P[n] ?? P.today} /></svg>);
}
