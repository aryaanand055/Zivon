import type { Metadata } from "next";
import { Landing } from "../components/landing/landing";
import Script from "next/script";
import { FAQS, SERVICES, SITE_URL, STUDIO } from "../components/landing/content";
import "./home.css";

const DESC = "Zivon Fitness is a gym and fitness studio in Kalapatti, Coimbatore with certified coaches: strength training, cardio, personal training, yoga, Zumba, CrossFit and online sessions. Open daily, 5:30 am to 12 noon and 4 to 9 pm.";
export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  alternates: { canonical: "/" },
  // absolute: the app layout adds "· Zivon" to every title, which the homepage does not want
  title: { absolute: "Zivon Fitness | Gym and personal training in Kalapatti, Coimbatore" },
  description: DESC,
  // the app layout keeps member and staff pages out of search; the public homepage must be indexed
  robots: { index: true, follow: true, googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1, "max-video-preview": -1 } },
  keywords: ["gym in Kalapatti", "gym in Coimbatore", "fitness studio Coimbatore", "personal trainer Coimbatore", "Zumba Coimbatore", "yoga classes Kalapatti", "CrossFit Coimbatore", "Zivon Fitness"],
  applicationName: "Zivon Fitness",
  category: "fitness",
  icons: { icon: "/icon.svg", apple: "/apple-touch-icon.png" },
  openGraph: { title: "Zivon Fitness | Don't wish for it. Work for it.", description: "A gym and fitness studio in Kalapatti, Coimbatore with certified coaches. Strength, cardio, personal training, yoga, Zumba and CrossFit.", url: "/", type: "website", locale: "en_IN", siteName: "Zivon Fitness", images: [{ url: "/og.png", width: 1200, height: 630, alt: "Zivon Fitness, Kalapatti, Coimbatore" }] },
  twitter: { card: "summary_large_image", title: "Zivon Fitness | Don't wish for it. Work for it.", description: "Gym, certified coaches and classes in Kalapatti, Coimbatore.", images: [{ url: "/og.png", alt: "Zivon Fitness, Kalapatti, Coimbatore" }] },
  other: { "geo.region": "IN-TN", "geo.placename": "Kalapatti, Coimbatore", "geo.position": "11.0662298;77.037575", ICBM: "11.0662298, 77.037575" },
};

const ld = {
  "@context": "https://schema.org", "@type": ["HealthClub", "ExerciseGym"], "@id": `${SITE_URL}/#gym`, name: STUDIO.name, url: SITE_URL, description: DESC,
  image: [`${SITE_URL}/og.png`, `${SITE_URL}/zivon-logo.png`], logo: `${SITE_URL}/zivon-logo.png`, hasMap: STUDIO.mapsLink,
  telephone: ["+919894499999", "+919994179939"], email: STUDIO.emails[0], slogan: "Don't wish for it. Work for it.",
  openingHoursSpecification: [
    { "@type": "OpeningHoursSpecification", dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"], opens: "05:30", closes: "12:00" },
    { "@type": "OpeningHoursSpecification", dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"], opens: "16:00", closes: "21:00" },
  ],
  address: { "@type": "PostalAddress", streetAddress: "7, Manikaraj Thottam, Kalapatti Main Rd, Sharp Nagar, Nehru Nagar West", addressLocality: "Coimbatore", addressRegion: "Tamil Nadu", postalCode: "641048", addressCountry: "IN" },
  geo: { "@type": "GeoCoordinates", latitude: 11.0662298, longitude: 77.037575 },
  areaServed: ["Kalapatti", "Nehru Nagar", "Saravanampatti", "Coimbatore"],
  hasOfferCatalog: { "@type": "OfferCatalog", name: "Services", itemListElement: SERVICES.map((s) => ({ "@type": "Offer", itemOffered: { "@type": "Service", name: s.name, description: s.text } })) },
  sameAs: [STUDIO.instagram, STUDIO.youtube],
};
const siteLd = { "@context": "https://schema.org", "@type": "WebSite", name: "Zivon Fitness", url: SITE_URL, inLanguage: "en-IN", publisher: { "@id": `${SITE_URL}/#gym` } };
const faqLd = { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: FAQS.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) };
const GTM = process.env.NEXT_PUBLIC_GTM_ID ?? "GTM-M47VL4R2"; // Google Tag Manager, public homepage only

export default function Page() {
  return (<>
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld) }} />
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqLd) }} />
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(siteLd) }} />
    {GTM && (<>
      <Script id="gtm" strategy="afterInteractive">{`window.dataLayer=window.dataLayer||[];window.dataLayer.push({'gtm.start':new Date().getTime(),event:'gtm.js'});`}</Script>
      <Script src={`https://www.googletagmanager.com/gtm.js?id=${GTM}`} strategy="afterInteractive" />
      <noscript><iframe src={`https://www.googletagmanager.com/ns.html?id=${GTM}`} height="0" width="0" style={{ display: "none", visibility: "hidden" }} title="Google Tag Manager" /></noscript>
    </>)}
    <Landing />
  </>);
}
