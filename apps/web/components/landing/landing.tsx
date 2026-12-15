"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { GymStage } from "./gym-stage";
import { CharStage } from "./char-stage";
import { Minis, type MiniSpec } from "./minis";
import { FAQS, NAV, RATING, REVIEWS, STOPS, STUDIO } from "./content";
import { me, home } from "../../lib/api";

const TRIO: MiniSpec[] = [{ seed: 21, anim: "wave", x: -1.7 }, { seed: 8, anim: "flex", x: 0 }, { seed: 44, anim: "dance", x: 1.7 }];
const COACH: MiniSpec[] = [{ seed: 5, anim: "flex", staff: true, x: 0 }];
const HELLO: MiniSpec[] = [{ seed: 63, anim: "wave", x: -0.9 }, { seed: 17, anim: "idle", x: 0.9 }];

function Reveal({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={"reveal " + className}>{children}</div>;
}

/** "Open now, until 9 pm" in studio time. Computed after mount so the server and browser never disagree. */
function useOpenNow() {
  const [t, setT] = useState<string | null>(null);
  useEffect(() => {
    const f = () => {
      const p = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "numeric", hour12: false }).formatToParts(new Date());
      const m = Number(p.find((x) => x.type === "hour")!.value) * 60 + Number(p.find((x) => x.type === "minute")!.value);
      setT(m >= 330 && m < 720 ? "Open now, until 12 noon" : m >= 960 && m < 1260 ? "Open now, until 9:00 pm" : m >= 720 && m < 960 ? "Closed now, reopens at 4:00 pm" : "Closed now, opens at 5:30 am");
    };
    f(); const id = setInterval(f, 60000); return () => clearInterval(id);
  }, []);
  return t;
}

export function Landing() {
  const openNow = useOpenNow();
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
    me().then((u) => setApp(home(u))).catch(() => setApp(null));
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }), { threshold: 0.2, rootMargin: "0px 0px -8% 0px" });
    document.querySelectorAll(".reveal").forEach((n) => io.observe(n));
    return () => { io.disconnect(); mq.removeEventListener("change", onMq); removeEventListener("scroll", onScroll); removeEventListener("resize", onScroll); cancelAnimationFrame(raf); document.documentElement.classList.remove("js"); };
  }, []);

  const go = (id: string) => (e: React.MouseEvent) => {
    e.preventDefault();
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    document.getElementById(id)?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  };

  return (
    <div className="lp t-dark" data-side={active === "visit" ? "full" : (STOPS.find((x) => x.id === active)?.shift ?? 0) >= 0 ? "left" : "right"}>
      <a className="skip" href="#content">Skip to content</a>
      {phone === true && <CharStage onActive={setActive} />}
      {phone === false && <GymStage onActive={setActive} />}

      <header className="lp-nav">
        <a className="mark" href="#top" onClick={go("top")} aria-label="Zivon Fitness, back to top">Zivon</a>
        <nav aria-label="Sections">
          {NAV.map((n) => (
            <a key={n.id} href={"#" + n.id} onClick={go(n.id)} aria-current={n.match.includes(active) ? "true" : undefined}>{n.label}</a>
          ))}
        </nav>
        <Link className="login" href={app ?? "/login"}>{app ? "Open my app" : "Log in"}</Link>
      </header>

      <main id="content">
        <section id="top" className="beat first" aria-labelledby="h-top">
          <div className="copy">
            <p className="eyebrow">Zivon Fitness · Kalapatti, Coimbatore</p>
            <h1 id="h-top">Don&rsquo;t wish for it.<br /><em>Work for it.</em></h1>
            <p className="lede">A calm, well-lit studio for people who want to feel stronger. Cardio, strength, personal training and classes, all under one roof.</p>
            <div className="actions">
              <a className="btn gold" href="#visit" onClick={go("visit")}>Visit the studio</a>
              <a className="btn plain" href="#welcome" onClick={go("welcome")}>Look inside</a>
            </div>
            <p className="open-now" aria-live="polite"><i className={openNow?.startsWith("Open") ? "dot on" : "dot"} aria-hidden="true" />{openNow ?? "Open daily, 5:30 am to 12 noon and 4 to 9 pm"}</p>
          </div>
          <a className="cue" href="#welcome" onClick={go("welcome")} aria-label="Scroll to the story"><span /></a>
        </section>

        <section id="welcome" className="beat right" aria-labelledby="h-welcome">
          <div className="copy"><Reveal>
            <p className="eyebrow">Promoting a healthy lifestyle</p>
            <h2 id="h-welcome">Step inside. Everyone here is working on something.</h2>
            <p>Open every day, {STUDIO.hours.replace(", every day", "")}. Fingerprint at the door, a friendly face at the desk, and a floor built so you never wait long for the equipment you came for.</p>
          </Reveal></div>
        </section>

        <section id="cardio" className="beat" aria-labelledby="h-cardio">
          <div className="copy"><Reveal>
            <p className="eyebrow">01 · Cardio</p>
            <h2 id="h-cardio">Move until it feels easy.</h2>
            <p>Treadmills, ellipticals and stationary bikes, lined up along the window wall with room to breathe.</p>
          </Reveal></div>
        </section>

        <section id="strength" className="beat right" aria-labelledby="h-strength">
          <div className="copy"><Reveal>
            <p className="eyebrow">02 · Strength</p>
            <h2 id="h-strength">Get stronger, one clean rep at a time.</h2>
            <p>Racks, benches and a full dumbbell run for <b>strength training</b>. Prefer a coach by your side? <b>Personal training</b> is one-on-one with a certified trainer.</p>
          </Reveal></div>
        </section>

        <section id="functional" className="beat" aria-labelledby="h-functional">
          <div className="copy"><Reveal>
            <p className="eyebrow">03 · Together</p>
            <h2 id="h-functional">Train with people, not just near them.</h2>
            <p><b>Cross training</b> and <b>group fitness sessions</b> on the functional floor: kettlebells, plyo boxes, bags and a good crowd.</p>
          </Reveal></div>
        </section>

        <section id="studio" className="beat right" aria-labelledby="h-studio">
          <div className="copy"><Reveal>
            <p className="eyebrow">04 · Upstairs studio</p>
            <h2 id="h-studio">Slower, lighter, louder. Your pick.</h2>
            <p><b>Yoga</b>, <b>Zumba</b>, <b>kids dance</b> and <b>kids fitness</b> in an open, air-conditioned room. Can&rsquo;t make it in? Join an <b>online session</b> from home.</p>
          </Reveal></div>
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

        <section id="app" className="beat right" aria-labelledby="h-app">
          <div className="copy"><Reveal>
            <p className="eyebrow">For members</p>
            <h2 id="h-app">Your own character, in our virtual gym.</h2>
            <p>Every visit earns XP, coins and streaks. Spend them on outfits for your character, then watch it walk through the door on the studio screen.</p>
          </Reveal>
          <Minis people={TRIO} height={260} label="Three Zivon member characters" /></div>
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
              <Minis people={HELLO} height={200} label="Two Zivon characters waving hello" />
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
