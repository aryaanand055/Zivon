// Everything the public homepage says, in one place. Sourced from zivonfitness.com and the Gympik listing.
export const STUDIO = {
  name: "Zivon Fitness",
  tagline: "Don't wish for it. Work for it.",
  address: ["7, Manikaraj Thottam, Kalapatti Main Rd", "Sharp Nagar, Nehru Nagar West", "Coimbatore, Tamil Nadu 641048"],
  hours: "5:30 am to 12 noon, then 4 pm to 9 pm, every day",
  phones: [{ label: "+91 98944 99999", href: "tel:+919894499999" }, { label: "+91 99941 79939", href: "tel:+919994179939" }],
  whatsapp: "https://wa.me/919894499999",
  emails: ["admin@zivonfitness.com"],
  instagram: "https://www.instagram.com/getfitwithkrish",
  youtube: "https://www.youtube.com/c/getfitwithkrish",
  mapsLink: "https://www.google.com/maps/place/Zivon+fitness/@11.0662298,77.037575,17z/data=!4m6!3m5!1s0x3ba8f96bedf8b2e5:0x36642bfe9a4abe70!8m2!3d11.0662298!4d77.037575",
  reviews: "https://www.google.com/maps/place/Zivon+fitness/@11.0662298,77.037575,17z/data=!4m6!3m5!1s0x3ba8f96bedf8b2e5:0x36642bfe9a4abe70!8m2!3d11.0662298!4d77.037575", // the Google listing, Reviews tab
  mapsEmbed: "https://maps.google.com/maps?q=11.0662298,77.037575&z=17&output=embed",
};

/** Each stop pairs a section on the page with a camera position in the 3D gym. */
export interface Stop { id: string; x: number; z: number; floor: 0 | 1; zoom: number; shift: number }
export const STOPS: Stop[] = [
  { id: "top", x: 0, z: 1, floor: 0, zoom: 27, shift: 0.2 },
  { id: "welcome", x: -12.5, z: 3.5, floor: 0, zoom: 14, shift: -0.2 },
  { id: "services", x: 0, z: 0, floor: 0, zoom: 30, shift: 0 },
  { id: "trainers", x: -8, z: -1.5, floor: 0, zoom: 12, shift: 0.2 },
  { id: "visit", x: 0, z: 1, floor: 0, zoom: 30, shift: 0 },
];

export const NAV = [
  { id: "services", label: "Services", match: ["services"] },
  { id: "trainers", label: "Trainers", match: ["trainers"] },
  { id: "visit", label: "Visit", match: ["visit"] },
];

export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://zivonfitness.com";

/** Answers use only facts from the studio's own site and listing. No prices or policies are invented. */
export const FAQS = [
  { q: "What are your opening hours?", a: "We are open every day, from 5:30 am to 12 noon and again from 4 pm to 9 pm." },
  { q: "How do I join, and what does it cost?", a: "Memberships are set up in person at the studio, so you can look around first. Visit our center for the best packages, or call or WhatsApp us on +91 98944 99999." },
  { q: "Do you offer personal training?", a: "Yes. Personal training is one-on-one with a certified trainer, and plans are built around your body type, BMI and metabolism." },
  { q: "Which classes do you run?", a: "Group fitness sessions, cross training, yoga, Zumba, kids dance and kids fitness. Online sessions are available too." },
  { q: "Where are you?", a: "Kalapatti Main Rd, Sharp Nagar, Nehru Nagar West, Coimbatore, Tamil Nadu. Use the directions link on this page to open us in Google Maps." },
];

/** Google rating and reviews, read from the studio's Google Maps listing on 15 Dec 2026. Review text is verbatim. */
export const RATING = { score: "4.8", count: 395 };
export const REVIEWS: { name: string; when?: string; text: string }[] = [
  { name: "Hari K.", when: "4 months ago", text: "I’ve had a great experience at Zivon Fitness. The gym is always clean and hygienic, creating a comfortable environment to work out. The premium-quality equipment is well maintained, and there’s a great variety for both strength and cardio training. The overall atmosphere is motivating, Highly recommended for anyone looking for a premium fitness experience!" },
  { name: "Karthikeyan D.", when: "4 months ago", text: "I’ve had a great experience at Zivon Fitness Studio. The gym has a clean, welcoming environment with well-maintained equipment, making every workout enjoyable." },
  { name: "Damien B.", when: "4 months ago", text: "My stress relieve place after a long day at work. Quality gym equipments surrounded by profesional coaches. The best place to plan your next transformation (if you listen to the coach of course)." },
  { name: "Ragulan E.", when: "4 months ago", text: "Best gym in the Kalapatti localty. The gym is well equipped. Highly recommended if u want a good transformation in a short span of time. The owner of the gym is very welcoming and friendly." },
  { name: "Vinod A.", when: "4 months ago", text: "The best environment to workout i have encountered in the locality. This place is a boon for me to get back to my norm self. The trainers are very encouraging and they push us to the exact right limits of what our body could really do." },
  { name: "Aaditya", when: "8 months ago", text: "I joined Zivon Fitness Centre with a goal to completely transform myself and the results speak for themselves. The trainers here played a major role in my journey. The environment is energetic and pushes you to be better every day." },
  { name: "Hari Priya", text: "Great gym with a friendly and motivating atmosphere. Prasath Master provides excellent guidance and training for both beginners and regular gym-goers. He is supportive, approachable, and helps everyone train with proper technique. Highly recommended!" },
  { name: "A Zivon member", text: "I experience a serene atmosphere every day during my workout visits." },
];

/** What the studio offers, from zivonfitness.com. Descriptions stay general: nothing about the 3D layout is claimed. */
export const SERVICES = [
  { n: "01", name: "Cardio", text: "Treadmills, ellipticals and stationary bikes to build stamina at your own pace." },
  { n: "02", name: "Strength training", text: "Build real strength with proper form and steady progress." },
  { n: "03", name: "Personal training", text: "One-on-one sessions with a certified coach, planned around your body type, BMI and metabolism." },
  { n: "04", name: "Cross training", text: "Mixed, full-body sessions that keep every workout fresh and challenging." },
  { n: "05", name: "Group fitness", text: "Train alongside others in coached sessions that keep you showing up." },
  { n: "06", name: "Yoga", text: "Slower sessions for flexibility, balance and a calmer mind." },
  { n: "07", name: "Zumba", text: "Dance-led cardio that feels more like a party than a workout." },
  { n: "08", name: "Kids dance", text: "Playful, energetic classes that get children moving to music." },
  { n: "09", name: "Kids fitness", text: "Safe, fun movement that builds healthy habits early." },
  { n: "10", name: "Online sessions", text: "Join live from home when you can't make it to the studio." },
];
