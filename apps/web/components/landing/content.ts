// Everything the public homepage says, in one place. Sourced from zivonfitness.com and the Gympik listing.
export const STUDIO = {
  name: "Zivon Fitness",
  tagline: "Don't wish for it. Work for it.",
  address: ["Kalapatti Main Rd, Sharp Nagar", "Nehru Nagar West, Coimbatore", "Tamil Nadu"],
  hours: "5:30 am to 9:00 pm, every day",
  phones: [{ label: "+91 99449 44999", href: "tel:+919944944999" }, { label: "+91 99941 79939", href: "tel:+919994179939" }],
  whatsapp: "https://wa.me/919944944999",
  emails: ["admin@zivonfitness.com"],
  instagram: "https://www.instagram.com/getfitwithkrish",
  youtube: "https://www.youtube.com/c/getfitwithkrish",
  mapsLink: "https://www.google.com/maps/search/?api=1&query=Zivon+Fitness+Kalapatti+Main+Rd+Nehru+Nagar+West+Coimbatore",
  reviews: "https://www.google.com/maps/search/?api=1&query=Zivon+Fitness+Kalapatti+Main+Rd+Nehru+Nagar+West+Coimbatore", // opens the Google listing, where the reviews tab is
  mapsEmbed: "https://maps.google.com/maps?q=Zivon+Fitness+Kalapatti+Main+Rd+Nehru+Nagar+West+Coimbatore&z=16&output=embed",
};

/** Each stop pairs a section on the page with a camera position in the 3D gym. */
export interface Stop { id: string; x: number; z: number; floor: 0 | 1; zoom: number; shift: number }
export const STOPS: Stop[] = [
  { id: "top", x: 0, z: 1, floor: 0, zoom: 27, shift: 0.2 },
  { id: "welcome", x: -12.5, z: 3.5, floor: 0, zoom: 13, shift: -0.2 },
  { id: "cardio", x: -3, z: -6.5, floor: 0, zoom: 12.5, shift: 0.2 },
  { id: "strength", x: 11, z: -2.8, floor: 0, zoom: 12.5, shift: -0.2 },
  { id: "functional", x: 6.5, z: 5.5, floor: 0, zoom: 11.5, shift: 0.2 },
  { id: "studio", x: 64, z: 0, floor: 1, zoom: 17, shift: -0.2 },
  { id: "trainers", x: -8, z: -1.5, floor: 0, zoom: 11, shift: 0.2 },
  { id: "app", x: 12, z: 7.2, floor: 0, zoom: 11, shift: -0.2 },
  { id: "visit", x: 0, z: 1, floor: 0, zoom: 30, shift: 0 },
];

export const NAV = [
  { id: "cardio", label: "Services", match: ["cardio", "strength", "functional", "studio"] },
  { id: "trainers", label: "Trainers", match: ["trainers"] },
  { id: "app", label: "The app", match: ["app"] },
  { id: "visit", label: "Visit", match: ["visit"] },
];

export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://zivonfitness.com";

/** Answers use only facts from the studio's own site and listing. No prices or policies are invented. */
export const FAQS = [
  { q: "What are your opening hours?", a: "We are open every day from 5:30 am to 9:00 pm." },
  { q: "How do I join, and what does it cost?", a: "Memberships are set up in person at the studio, so you can look around first. Visit our center for the best packages, or call or WhatsApp us on +91 99449 44999." },
  { q: "Do you offer personal training?", a: "Yes. Personal training is one-on-one with a certified trainer, and plans are built around your body type, BMI and metabolism." },
  { q: "Which classes do you run?", a: "Group fitness sessions, cross training, yoga, Zumba, kids dance and kids fitness. Online sessions are available too." },
  { q: "Where are you?", a: "Kalapatti Main Rd, Sharp Nagar, Nehru Nagar West, Coimbatore, Tamil Nadu. Use the directions link on this page to open us in Google Maps." },
];
