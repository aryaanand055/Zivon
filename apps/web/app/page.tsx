import type { Metadata } from "next";
import { Landing } from "../components/landing/landing";
import Script from "next/script";
import { FAQS, SITE_URL, STUDIO } from "../components/landing/content";
import "./landing.css";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  alternates: { canonical: "/" },
  title: "Zivon Fitness · Gym, personal training and classes in Kalapatti, Coimbatore",
  description: "Zivon Fitness in Kalapatti, Coimbatore: cardio, strength training, personal training, cross training, yoga, Zumba and kids fitness. Open 5:30 am to 9 pm.",
  openGraph: { title: "Zivon Fitness · Don't wish for it. Work for it.", description: "A calm, well-lit gym and fitness studio in Kalapatti, Coimbatore.", type: "website", locale: "en_IN", siteName: "Zivon Fitness", images: [{ url: "/og.png", width: 1200, height: 630, alt: "The Zivon Fitness gym floor, black and gold, with members training" }] },
  twitter: { card: "summary_large_image", title: "Zivon Fitness · Don't wish for it. Work for it.", description: "Gym, personal training and classes in Kalapatti, Coimbatore.", images: ["/og.png"] },
};

const ld = {
  "@context": "https://schema.org", "@type": ["HealthClub", "LocalBusiness"], name: STUDIO.name, url: SITE_URL, image: `${SITE_URL}/og.png`, hasMap: STUDIO.mapsLink,
  telephone: "+919944944999", email: STUDIO.emails[0], openingHours: "Mo-Su 05:30-21:00",
  address: { "@type": "PostalAddress", streetAddress: "Kalapatti Main Rd, Sharp Nagar, Nehru Nagar West", addressLocality: "Coimbatore", addressRegion: "Tamil Nadu", addressCountry: "IN" },
  sameAs: [STUDIO.instagram, STUDIO.youtube],
};
const faqLd = { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: FAQS.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) };
const GA = process.env.NEXT_PUBLIC_GA_ID; // analytics stay off until an ID is set

export default function Page() {
  return (<>
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld) }} />
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqLd) }} />
    {GA && (<>
      <Script src={`https://www.googletagmanager.com/gtag/js?id=${GA}`} strategy="afterInteractive" />
      <Script id="ga" strategy="afterInteractive">{`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());gtag('config','${GA}');`}</Script>
    </>)}
    <Landing />
  </>);
}
