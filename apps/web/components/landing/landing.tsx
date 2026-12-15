"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { GymStage } from "./gym-stage";
import { CharStage } from "./char-stage";
import { Minis, type MiniSpec } from "./minis";
import { Cursor } from "./cursor";
import { ServicesCarousel } from "./services-carousel";
import { FAQS, NAV, RATING, REVIEWS, STOPS, STUDIO } from "./content";
import { me, home } from "../../lib/api";

const COACH: MiniSpec[] = [{ seed: 5, anim: "flex", staff: true, x: 0 }];
const HELLO: MiniSpec[] = [{ seed: 63, anim: "wave", x: -0.9 }, { seed: 17, anim: "idle", x: 0.9 }];

function Reveal({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={"reveal " + className}>{children}</div>;
}

/** "Open now, until 9 pm" in studio time. Computed after mount so the server and browser never disagree. */
export function Landing() {
  const ph = useRef<HTMLHeadingElement>(null), fly = useRef<HTMLDivElement>(null), mark = useRef<HTMLAnchorElement>(null);
  const [active, setActive] = useState("top");
  const [phone, setPhone] = useState<boolean | null>(null); // phones get characters only; everything else gets the gym
  const [app, setApp] = useState<string | null>(null);

  useEffect(() => {
    document.documentElement.classList.add("js");
    const mq = matchMedia("(max-width: 760px)"); setPhone(mq.matches);
    const onMq = () => setPhone(mq.matches); mq.addEventListener("change", onMq);
    // scroll-linked motion for the copy (parallax); skipped for reduced motion
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    const beats = Array.from(document.querySelectorAll<HTMLElement>(".beat"));
    const tick = () => { raf = 0; const mid = innerHeight / 2;
      for (const b of beats) { const r = b.getBoundingClientRect(); if (r.bottom < -200 || r.top > innerHeight + 200) continue;
        const t = Math.max(-1, Math.min(1, (r.top + r.height / 2 - mid) / innerHeight)); b.style.setProperty("--t", t.toFixed(3)); b.style.setProperty("--a", Math.abs(t).toFixed(3)); } };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(tick); };
    if (!reduce) { addEventListener("scroll", onScroll, { passive: true }); addEventListener("resize", onScroll); tick(); }
    // pointer parallax for the hero (fine pointers only)
    const hero = document.getElementById("top"); let mraf = 0, mx = 0, my = 0;
    const onMove = (e: PointerEvent) => { mx = (e.clientX / innerWidth) * 2 - 1; my = (e.clientY / innerHeight) * 2 - 1; if (!mraf) mraf = requestAnimationFrame(() => { mraf = 0; hero?.style.setProperty("--mx", mx.toFixed(3)); hero?.style.setProperty("--my", my.toFixed(3)); const f = fly.current; f?.style.setProperty("--mx", mx.toFixed(3)); f?.style.setProperty("--my", my.toFixed(3)); }); };
    const fine = matchMedia("(hover: hover) and (pointer: fine)").matches;
    if (fine && !reduce) addEventListener("pointermove", onMove, { passive: true });
    me().then((u) => setApp(home(u))).catch(() => setApp(null));
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }), { threshold: 0.2, rootMargin: "0px 0px -8% 0px" });
    document.querySelectorAll(".reveal").forEach((n) => io.observe(n));
    return () => { io.disconnect(); mq.removeEventListener("change", onMq); removeEventListener("scroll", onScroll); removeEventListener("resize", onScroll); removeEventListener("pointermove", onMove); cancelAnimationFrame(mraf); cancelAnimationFrame(raf); document.documentElement.classList.remove("js"); };
  }, []);

  // ZIVON starts huge in the hero and, as you scroll, travels to the top left of the header and docks there.
  useEffect(() => {
    const f = fly.current, h = ph.current, m = mark.current;
    if (!f || !h || !m) return;
    const root = f.closest(".lp") as HTMLElement;
    let w0 = 1, top0 = 0, left0 = 0, mx = 0, my = 0, mw = 1, raf = 0;
    const measure = () => {
      f.style.transform = "none"; const prev = f.style.left; f.style.left = "0"; f.style.top = "0";
      const r = h.getBoundingClientRect(); left0 = r.left; top0 = r.top + scrollY; w0 = r.width;
      f.style.setProperty("--w", r.width + "px"); f.style.setProperty("--h", r.height + "px");
      const q = m.getBoundingClientRect(); mx = q.left; my = q.top + q.height / 2; mw = q.width; f.style.left = prev;
    };
    const place = () => {
      raf = 0;
      const p = Math.max(0, Math.min(1, scrollY / (innerHeight * 0.6)));
      const e = p * p * (3 - 2 * p);
      const k = 1 + (mw / w0 - 1) * e;
      const hh = f.offsetHeight;
      const x = left0 + (mx - left0) * e;
      const y = (top0 - scrollY) * (1 - e) + (my - (hh * k) / 2) * e;
      f.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) scale(${k.toFixed(4)})`;
      f.style.setProperty("--p", e.toFixed(3));
      root.classList.toggle("docked", p >= 0.995);
    };
    const upd = () => { if (!raf) raf = requestAnimationFrame(place); };
    const redo = () => { measure(); place(); };
    document.fonts?.ready.then(redo); redo();
    addEventListener("scroll", upd, { passive: true }); addEventListener("resize", redo);
    return () => { removeEventListener("scroll", upd); removeEventListener("resize", redo); cancelAnimationFrame(raf); };
  }, []);

  const go = (id: string) => (e: React.MouseEvent) => {
    e.preventDefault();
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    document.getElementById(id)?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  };

  return (
    <div className="lp t-dark" data-side={active === "visit" || active === "services" ? "full" : (STOPS.find((x) => x.id === active)?.shift ?? 0) >= 0 ? "left" : "right"}>
      <a className="skip" href="#content">Skip to content</a>
      <Cursor />
      {phone === true && <CharStage onActive={setActive} />}
      {phone === false && <GymStage onActive={setActive} />}

      <div className="zivon fly" ref={fly} aria-hidden="true">
        <span className="back">ZIVON</span>
        {["Z", "I", "V", "O", "N"].map((c, i) => (<span key={i} className={"l" + (c === "O" ? " o" : "")} style={{ "--d": [0.5, 0.9, 0.6, 1.1, 0.7][i], "--i": i } as React.CSSProperties}>{c}</span>))}
      </div>
      <header className="lp-nav">
        <a className="mark" ref={mark} href="#top" onClick={go("top")} aria-label="Zivon Fitness, back to top">ZIV<b>O</b>N</a>
        <nav aria-label="Sections">
          {NAV.map((n) => (
            <a key={n.id} href={"#" + n.id} onClick={go(n.id)} aria-current={n.match.includes(active) ? "true" : undefined}>{n.label}</a>
          ))}
        </nav>
        <Link className="login" href={app ?? "/login"}>{app ? "Open my app" : "Log in"}</Link>
      </header>

      <main id="content">
        <section id="top" className="beat first hero" aria-labelledby="h-top">
          <div className="hero-copy">
            <h1 id="h-top" className="zivon ph" aria-label="Zivon" ref={ph}>ZIVON</h1>
            <p className="tag">Don&rsquo;t wish for it. <em>Work for it.</em></p>
          </div>
          <a className="cue" href="#welcome" onClick={go("welcome")} aria-label="Scroll down"><span /></a>
        </section>

        <section id="welcome" className="beat right" aria-labelledby="h-welcome">
          <div className="copy"><Reveal>
            <p className="eyebrow">Promoting a healthy lifestyle</p>
            <h2 id="h-welcome">Everyone here is working on something.</h2>
            <p>Zivon Fitness is a friendly neighbourhood studio with certified trainers and a routine for every age. Come in, look around, and start where you are.</p>
          </Reveal></div>
        </section>

        <section id="services" className="beat wide" aria-labelledby="h-services">
          <div className="wide-head"><Reveal>
            <p className="eyebrow">What we offer</p>
            <h2 id="h-services">Ten ways to move.</h2>
          </Reveal></div>
          <ServicesCarousel />
        </section>

        <section id="trainers" className="beat" aria-labelledby="h-trainers">
          <div className="copy"><Reveal>
            <p className="eyebrow">Trainers who care</p>
            <h2 id="h-trainers">Your success is our goal.</h2>
            <p>Coaches study your body type, BMI and metabolism before they write a plan, so the plan fits you instead of the other way round.</p>
            <p className="who"><b>Krish</b> leads the studio, and runs online sessions to a following of thousands. <a href={STUDIO.instagram} rel="noopener">Instagram</a> · <a href={STUDIO.youtube} rel="noopener">YouTube</a></p>
          </Reveal>
          <div className="mini-right"><Minis people={COACH} height={230} label="A Zivon trainer flexing" /></div></div>
        </section>

        <section id="visit" className="beat last" aria-labelledby="h-visit">
          <div className="visit">
            <Reveal>
              <p className="eyebrow">Visit us</p>
              <h2 id="h-visit">Come see it for yourself.</h2>
              <p className="lede">Memberships are set up in person, so you can try the floor first. Visit our center for the best packages.</p>
            </Reveal>
            <Reveal className="facts">
              <dl>
                <div><dt>Where</dt><dd>{STUDIO.address.map((l) => <span key={l}>{l}</span>)}<a href={STUDIO.mapsLink} rel="noopener">Get directions</a></dd></div>
                <div><dt>Open</dt><dd>{STUDIO.hours}</dd></div>
                <div><dt>Call</dt><dd>{STUDIO.phones.map((p) => <a key={p.href} href={p.href}>{p.label}</a>)}<a href={STUDIO.whatsapp} rel="noopener">WhatsApp us</a></dd></div>
                <div><dt>Reviews</dt><dd><a href={STUDIO.reviews} rel="noopener">Read our reviews on Google</a></dd></div>
                <div><dt>Write</dt><dd>{STUDIO.emails.map((e) => <a key={e} href={"mailto:" + e}>{e}</a>)}</dd></div>
              </dl>
              <Minis people={HELLO} height={200} label="Two figures waving hello" />
            </Reveal>
            <Reveal className="map">
              <iframe title="Zivon Fitness on Google Maps" src={STUDIO.mapsEmbed} loading="lazy" referrerPolicy="no-referrer-when-downgrade" />
            </Reveal>
          </div>
          <section className="reviews" aria-labelledby="h-reviews">
            <h2 id="h-reviews"><span className="score">{RATING.score}</span> on Google <span className="count">from {RATING.count} reviews</span></h2>
            <div className="quotes">
              {REVIEWS.map((r) => (
                <figure key={r.name}><blockquote><p>{r.text}</p></blockquote><figcaption>{r.name} · Google review, {r.when}</figcaption></figure>
              ))}
            </div>
            <a className="more" href={STUDIO.reviews} rel="noopener">Read all reviews on Google</a>
          </section>
          <section className="faq" aria-labelledby="h-faq">
            <h2 id="h-faq">Good to know</h2>
            {FAQS.map((f) => (<details key={f.q}><summary>{f.q}</summary><p>{f.a}</p></details>))}
          </section>
          <footer className="foot">
            <span>© {new Date().getFullYear()} Zivon Fitness</span>
            <span className="foot-links"><a href="#cardio" onClick={go("cardio")}>Services</a><a href="#trainers" onClick={go("trainers")}>Trainers</a><a href={STUDIO.reviews} rel="noopener">Google reviews</a><a href={STUDIO.instagram} rel="noopener">Instagram</a><a href={STUDIO.youtube} rel="noopener">YouTube</a><Link href="/privacy">Privacy</Link><Link href="/login">Member login</Link></span>
          </footer>
        </section>
      </main>

      <div className="quick" role="group" aria-label="Contact the studio">
        <a href={STUDIO.phones[0].href}>Call</a>
        <a href={STUDIO.whatsapp} rel="noopener">WhatsApp</a>
        <a href={STUDIO.mapsLink} rel="noopener">Directions</a>
      </div>
    </div>
  );
}
