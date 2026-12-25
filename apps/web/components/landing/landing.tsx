"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Cursor } from "./cursor";
import { Quotes } from "./quotes";
import { RibbonsGL } from "./ribbons-gl";
import { Manifesto } from "./manifesto";
import { CoachStage } from "./coach-stage";
import { startFill } from "./title-fill";
import { startGlare } from "./title-glare";
import { ServicesPin } from "./services-pin";
import { FAQS, RATING, REVIEWS, SERVICES, STUDIO } from "./content";
import { me, home } from "../../lib/api";

function Reveal({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={"reveal " + className}>{children}</div>;
}

const NAV = [{ id: "services", label: "Services" }, { id: "coaches", label: "Coaches" }, { id: "visit", label: "Visit" }];

export function Landing() {
  const [app, setApp] = useState<string | null>(null);
  const [active, setActive] = useState("");
  const [past, setPast] = useState(false);
  const [ready, setReady] = useState(false), [go0, setGo0] = useState(false);

  // Once the outlined letters have landed, the gold fills in from the left in uneven sweeps.
  useEffect(() => {
    if (!ready) return;
    const reel = document.querySelector<HTMLElement>(".reel"); if (!reel) return;
    const a = startFill(reel, 2200, matchMedia("(prefers-reduced-motion: reduce)").matches), b = startGlare(reel);
    return () => { a(); b(); };
  }, [ready]);

  useEffect(() => {
    document.documentElement.classList.add("js");
    // The title only appears once its font is in (so it never flashes in a fallback face); the rest of the page follows after the letters land.
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let t1 = 0, off = false;
    Promise.race([Promise.all([document.fonts.load('900 1em "Playfair Display"'), document.fonts.load('400 1em "Pinyon Script"')]), new Promise((r) => setTimeout(r, 3000))]).then(() => {
      if (off) return; setReady(true); t1 = window.setTimeout(() => setGo0(true), reduce ? 0 : 2300);
    });
    me().then((u) => setApp(home(u))).catch(() => setApp(null));
    // Entrances follow the scroll: each block's --rv goes 0 to 1 while its top moves from the bottom of the screen to the middle.
    const reveals = Array.from(document.querySelectorAll<HTMLElement>(".reveal, .pin, .coach-fig, .zr-foot, .finale"));
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const prev = new Map<HTMLElement, string>();
    const reveal = () => { const vh = innerHeight; const tops = reveals.map((el) => el.getBoundingClientRect().top); reveals.forEach((el, i) => { const v = (still ? 1 : Math.min(1, Math.max(0, (vh - tops[i]) / (vh * 0.5)))).toFixed(3); if (prev.get(el) !== v) { prev.set(el, v); el.style.setProperty("--rv", v); } }); };
    reveal();
    // which section is on screen (for the nav underline), and whether the hero has gone (for the header wordmark)
    const ids = ["top", ...NAV.map((n) => n.id)];
    let raf = 0;
    const tick = () => {
      raf = 0; setPast(scrollY > innerHeight * 0.6); reveal();
      let cur = ""; for (const id of ids) { const e = document.getElementById(id); if (e && e.getBoundingClientRect().top < innerHeight * 0.5) cur = id; }
      setActive(cur);
    };
    const on = () => { if (!raf) raf = requestAnimationFrame(tick); };
    addEventListener("scroll", on, { passive: true }); addEventListener("resize", on); tick();
    return () => { off = true; clearTimeout(t1);  removeEventListener("scroll", on); removeEventListener("resize", on); cancelAnimationFrame(raf); document.documentElement.classList.remove("js"); };
  }, []);

  const go = (id: string) => (e: React.MouseEvent) => {
    e.preventDefault();
    document.getElementById(id)?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
  };

  return (
    <div className={"zr" + (past ? " past" : "") + (ready ? " ready" : "") + (go0 ? " go" : "")}>
      <a className="skip" href="#content">Skip to content</a>
      <div className="m-bg" aria-hidden="true" />
      <RibbonsGL layer="back" />
      <RibbonsGL layer="front" />
      <Cursor />

      <header className="zr-nav">
        <a className="mark" href="#top" onClick={go("top")} aria-label="Zivon Fitness, back to top">Zivon</a>
        <nav aria-label="Sections">
          {NAV.map((n) => <a key={n.id} href={"#" + n.id} onClick={go(n.id)} aria-current={active === n.id ? "true" : undefined}>{n.label}</a>)}
        </nav>
        <Link className="login" href={app ?? "/login"}>{app ? "Open my app" : "Member login"}</Link>
      </header>

      <main id="content">
        <section id="top" className="zr-hero" data-rk="0" aria-labelledby="h-top">
          <h1 id="h-top" className="reel" aria-label="Zivon Fitness, gym and fitness studio in Kalapatti, Coimbatore">
            {"Zivon".split("").map((c, i) => <span key={i} className="ch" data-c={c} style={{ ["--i" as string]: i }} aria-hidden="true"><b data-c={c}>{c}</b></span>)}</h1>
          <div className="hero-meta"><span>Kalapatti, Coimbatore</span><p className="tag">Don&rsquo;t wish for it. Work for it.</p><span>Open daily from 5:30 am</span></div>
          <div className="hero-foot">
            <a className="cue" href="#welcome" onClick={go("welcome")}>Scroll</a>
          </div>
        </section>

        <Manifesto stats={[{ v: String(RATING.score), l: "Google rating", gold: true }, { v: "15+", l: "Services" }, { v: "5:30", l: "Doors open, am" }]} />

        <div data-rk="2" className="rk" aria-hidden="true" />
        <ServicesPin />

        <section id="coaches" className="block coaches" data-rk="3" aria-labelledby="h-coaches">
          <div className="coach-fig" aria-hidden="false">
            <span className="coach-word" aria-hidden="true">CERTIFIED</span>
            <CoachStage />
          </div>
          <Reveal className="anim-slide">
            <h2 id="h-coaches">We care for you</h2>
            <p className="lede">Every coach here is certified, and your success is our goal. Coaches study your body type, BMI and metabolism before they write a plan, so the plan fits you instead of the other way round.</p>
            <p className="who"><b>Krish</b> leads the studio and runs online sessions for a following of thousands. <a href={STUDIO.instagram} rel="noopener">Instagram</a> and <a href={STUDIO.youtube} rel="noopener">YouTube</a></p>
          </Reveal>
        </section>

        <section id="visit" className="block visit" data-rk="4" aria-labelledby="h-visit">
          <Reveal className="anim-wipe"><h2 id="h-visit">Come see it for yourself</h2>
            <p className="lede">Memberships are set up in person, so you can try the floor first.</p></Reveal>
          <div className="visit-grid">
            <Reveal className="facts anim-slide">
              <dl>
                <div><dt>Where</dt><dd>{STUDIO.address.map((l) => <span key={l}>{l}</span>)}<a href={STUDIO.mapsLink} rel="noopener">Get directions</a></dd></div>
                <div><dt>Open</dt><dd>{STUDIO.hours}</dd></div>
                <div><dt>Call</dt><dd>{STUDIO.phones.map((p) => <a key={p.href} href={p.href}>{p.label}</a>)}<a href={STUDIO.whatsapp} rel="noopener">WhatsApp us</a></dd></div>
                <div><dt>Write</dt><dd>{STUDIO.emails.map((e) => <a key={e} href={"mailto:" + e}>{e}</a>)}</dd></div>
              </dl>
            </Reveal>
            <Reveal className="map anim-zoom"><iframe title="Zivon Fitness on Google Maps" src={STUDIO.mapsEmbed} loading="lazy" referrerPolicy="no-referrer-when-downgrade" /></Reveal>
          </div>
          <Reveal className="reviews-wrap anim-blur"><section className="reviews" aria-labelledby="h-reviews">
            <h2 id="h-reviews"><span className="score">{RATING.score}</span> on Google, from {RATING.count} reviews</h2>
            <Quotes />
            <a className="more" href={STUDIO.reviews} rel="noopener">Read all reviews on Google</a>
          </section></Reveal>
          <Reveal className="faq-wrap anim-rise"><section className="faq" aria-labelledby="h-faq">
            <h2 id="h-faq">Good to know</h2>
            {FAQS.map((f) => (<details key={f.q}><summary>{f.q}</summary><p>{f.a}</p></details>))}
          </section></Reveal>
        </section>

        {/* the ribbons meet here and become the logo */}
        <section className="finale" data-rk="end" aria-label="The Zivon Fitness logo">
          <div className="finale-stick"><img className="finale-logo-m" src="/zivon-logo.png" alt="" aria-hidden="true" width="1001" height="799" loading="lazy" /><p className="finale-line">Don&rsquo;t wish for it. Work for it.</p></div>
        </section>

        <footer className="zr-foot">
          <p className="foot-brand" aria-hidden="true">Zivon Fitness</p>
          <div className="cols">
            <div><h3>Visit</h3><address>{STUDIO.address.map((l) => <span key={l}>{l}</span>)}<span>{STUDIO.hours}</span></address></div>
            <ul className="links"><li><a href="#services" onClick={go("services")}>Services</a></li><li><a href="#coaches" onClick={go("coaches")}>Coaches</a></li><li><Link href="/privacy">Privacy Policy</Link></li><li><Link href="/login">Member login</Link></li></ul>
            <div className="follow"><h3>Follow</h3><a href={STUDIO.instagram} rel="noopener">Instagram</a><a href={STUDIO.youtube} rel="noopener">YouTube</a><a href={STUDIO.whatsapp} rel="noopener">WhatsApp</a><a href={STUDIO.reviews} rel="noopener">Google reviews</a></div>
          </div>
          <p className="end">© {new Date().getFullYear()} Zivon Fitness, Kalapatti, Coimbatore. {STUDIO.phones.map((p) => p.label).join(", ")}</p>
        </footer>
      </main>

      <div className="quick" role="group" aria-label="Contact the studio">
        <a href={STUDIO.phones[0].href}>Call</a>
        <a href={STUDIO.whatsapp} rel="noopener">WhatsApp</a>
        <a href={STUDIO.mapsLink} rel="noopener">Directions</a>
      </div>
    </div>
  );
}
