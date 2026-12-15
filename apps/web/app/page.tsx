import type { Metadata } from "next";
import { Landing } from "../components/landing/landing";
import Script from "next/script";
import { FAQS, RATING, SITE_URL, STUDIO } from "../components/landing/content";
import "./landing.css";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  alternates: { canonical: "/" },
  title: "Zivon Fitness · Gym, personal training and classes in Kalapatti, Coimbatore",
  description: "Zivon Fitness in Kalapatti, Coimbatore: cardio, strength training, personal training, cross training, yoga, Zumba and kids fitness. Open daily, 5:30 am to 12 noon and 4 to 9 pm.",
  openGraph: { title: "Zivon Fitness · Don't wish for it. Work for it.", description: "A calm, well-lit gym and fitness studio in Kalapatti, Coimbatore.", type: "website", locale: "en_IN", siteName: "Zivon Fitness", images: [{ url: "/og.png", width: 1200, height: 630, alt: "The Zivon Fitness gym floor, black and gold, with members training" }] },
  twitter: { card: "summary_large_image", title: "Zivon Fitness · Don't wish for it. Work for it.", description: "Gym, personal training and classes in Kalapatti, Coimbatore.", images: ["/og.png"] },
};

const ld = {
  "@context": "https://schema.org", "@type": ["HealthClub", "LocalBusiness"], name: STUDIO.name, url: SITE_URL, image: `${SITE_URL}/og.png`, hasMap: STUDIO.mapsLink,
  telephone: "+919894499999", email: STUDIO.emails[0], openingHours: ["Mo-Su 05:30-12:00", "Mo-Su 16:00-21:00"],
  address: { "@type": "PostalAddress", streetAddress: "7, Manikaraj Thottam, Kalapatti Main Rd, Sharp Nagar, Nehru Nagar West", addressLocality: "Coimbatore", addressRegion: "Tamil Nadu", postalCode: "641048", addressCountry: "IN" },
  geo: { "@type": "GeoCoordinates", latitude: 11.0662298, longitude: 77.037575 },
  aggregateRating: { "@type": "AggregateRating", ratingValue: RATING.score, reviewCount: RATING.count },
  sameAs: [STUDIO.instagram, STUDIO.youtube],
};
const faqLd = { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: FAQS.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) };
const GTM = process.env.NEXT_PUBLIC_GTM_ID ?? "GTM-M47VL4R2"; // Google Tag Manager, public homepage only

export default function Page() {
  return (<>
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld) }} />
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqLd) }} />
    {GTM && (<>
      <Script id="gtm" strategy="afterInteractive">{`window.dataLayer=window.dataLayer||[];window.dataLayer.push({'gtm.start':new Date().getTime(),event:'gtm.js'});`}</Script>
      <Script src={`https://www.googletagmanager.com/gtm.js?id=${GTM}`} strategy="afterInteractive" />
      <noscript><iframe src={`https://www.googletagmanager.com/ns.html?id=${GTM}`} height="0" width="0" style={{ display: "none", visibility: "hidden" }} title="Google Tag Manager" /></noscript>
    </>)}
    <Landing />
  </>);
}
