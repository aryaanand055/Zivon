import type { Metadata } from "next";
import { Landing } from "../components/landing/landing";
import { STUDIO } from "../components/landing/content";
import "./landing.css";

export const metadata: Metadata = {
  title: "Zivon Fitness · Gym, personal training and classes in Kalapatti, Coimbatore",
  description: "Zivon Fitness in Kalapatti, Coimbatore: cardio, strength training, personal training, cross training, yoga, Zumba and kids fitness. Open 5:30 am to 9 pm.",
  openGraph: { title: "Zivon Fitness · Don't wish for it. Work for it.", description: "A calm, well-lit gym and fitness studio in Kalapatti, Coimbatore.", type: "website", locale: "en_IN" },
};

const ld = {
  "@context": "https://schema.org", "@type": "HealthClub", name: STUDIO.name, url: "https://zivonfitness.com",
  telephone: "+919944944999", email: STUDIO.emails[0], openingHours: "Mo-Su 05:30-21:00",
  address: { "@type": "PostalAddress", streetAddress: "Kalapatti Main Rd, Sharp Nagar, Nehru Nagar West", addressLocality: "Coimbatore", addressRegion: "Tamil Nadu", addressCountry: "IN" },
  sameAs: [STUDIO.instagram, STUDIO.youtube],
};

export default function Page() {
  return (<>
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld) }} />
    <Landing />
  </>);
}
