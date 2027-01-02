// Starting catalog of cosmetics and animations. Every item unlocks by level (or visits / streak); nothing is bought. Admins edit it in Unlocks admin; it is only created when the catalog is empty.
type Seed = { type: string; name: string; payload: Record<string, unknown>; price: number; minLevel?: number; gating?: { type: string; value: number }; stock?: number; isDefault?: boolean; description?: string };
const outfit = (name: string, payload: Record<string, unknown>, price: number, extra: Partial<Seed> = {}): Seed => ({ type: "outfit", name, payload: { dress: "none", topDesign: "none", ...payload }, price, ...extra });

export const CATALOG_SEED: Seed[] = [
  // Everyone starts with these.
  outfit("Starter kit", { top: "tee", topColor: 0x3f8cff, bottom: "shorts", bottomColor: 0x2b2f3a }, 0, { isDefault: true }),
  outfit("Studio black", { top: "tank", topColor: 0x1b1c1f, bottom: "shorts", bottomColor: 0x2f3237 }, 0, { isDefault: true }),
  { type: "shoes", name: "White sneakers", payload: { shoes: "sneaker", shoeColor: 0xffffff }, price: 0, isDefault: true },
  { type: "animation", name: "Walk in", payload: { entrance: "walk" }, price: 0, isDefault: true },
  { type: "animation", name: "Wave and walk out", payload: { exit: "walk" }, price: 0, isDefault: true },
  // Outfits
  outfit("Court blue jersey", { top: "jersey", topColor: 0x3f8cff, topDesign: "stripes", designColor: 0xffffff, bottom: "shorts", bottomColor: 0x1b1c1f }, 150),
  outfit("Red racer", { top: "tee", topColor: 0xff5a5f, topDesign: "racing", designColor: 0xffffff, bottom: "bike", bottomColor: 0x1b1c1f }, 200),
  outfit("Gold hoodie set", { top: "hoodie", topColor: 0xc9a24b, bottom: "joggers", bottomColor: 0x1b1c1f }, 300, { minLevel: 2 }),
  outfit("Green zip and tights", { top: "zip", topColor: 0x2ecc71, bottom: "tights", bottomColor: 0x111827 }, 250),
  outfit("Pink sporty dress", { dress: "sporty", top: "tank", topColor: 0xf472b6, bottomColor: 0xffffff }, 350),
  outfit("Sunny overalls", { dress: "overalls", top: "tee", topColor: 0xf5b700, bottomColor: 0x23324a }, 400, { minLevel: 3 }),
  outfit("Midnight jumpsuit", { dress: "jumpsuit", top: "tee", topColor: 0x23324a }, 600, { minLevel: 5 }),
  outfit("Legend jersey", { top: "jersey", topColor: 0xc9a24b, topDesign: "star", designColor: 0x1b1c1f, bottom: "pants", bottomColor: 0x1b1c1f }, 1500, { gating: { type: "visits", value: 100 }, description: "For members with 100 visits." }),
  // Shoes
  { type: "shoes", name: "Red high-tops", payload: { shoes: "hightop", shoeColor: 0xff5a5f }, price: 200 },
  { type: "shoes", name: "Slides", payload: { shoes: "slides", shoeColor: 0x3f8cff }, price: 120 },
  { type: "shoes", name: "Trail boots", payload: { shoes: "boots", shoeColor: 0xb8694a }, price: 300, minLevel: 2 },
  { type: "shoes", name: "Gold sneakers", payload: { shoes: "sneaker", shoeColor: 0xc9a24b }, price: 500, minLevel: 4 },
  // Accessories
  ...([["Sweatband", "sweatband", 60, 0xffffff], ["Headband", "headband", 80, 0xff5a5f], ["Beanie", "beanie", 120, 0x4d5b66], ["Sunglasses", "sunglasses", 150, 0x111827], ["Watch", "watch", 160, 0x111827],
       ["Gloves", "gloves", 180, 0x1b1c1f], ["Cap", "cap", 200, 0x3f8cff], ["Backpack", "backpack", 220, 0xff7043], ["Headphones", "headphones", 250, 0x111827]] as const)
    .map(([name, accessory, price, accColor]): Seed => ({ type: "accessory", name, payload: { accessory, accColor }, price })),
  { type: "accessory", name: "Gold chain", payload: { accessory: "chain", accColor: 0xc9a24b }, price: 400, minLevel: 3 },
  // Entrances and departures (bigger ones need a higher level)
  { type: "animation", name: "Sprint in", payload: { entrance: "run" }, price: 150, minLevel: 2 },
  { type: "animation", name: "Hop in", payload: { entrance: "jump" }, price: 250, minLevel: 3 },
  { type: "animation", name: "Dance in", payload: { entrance: "dance" }, price: 400, minLevel: 4 },
  { type: "animation", name: "Slide in", payload: { entrance: "slide" }, price: 600, minLevel: 6 },
  { type: "animation", name: "Pop in", payload: { entrance: "pop" }, price: 0, gating: { type: "streak_weeks", value: 4 }, description: "Earned with a 4-week streak." },
  { type: "animation", name: "Sprint out", payload: { exit: "run" }, price: 150, minLevel: 2 },
  { type: "animation", name: "Hop out", payload: { exit: "jump" }, price: 250, minLevel: 3 },
  { type: "animation", name: "Dance out", payload: { exit: "dance" }, price: 400, minLevel: 4 },
  { type: "animation", name: "Moonwalk out", payload: { exit: "moonwalk" }, price: 500, minLevel: 5 },
  { type: "animation", name: "Poof out", payload: { exit: "pop" }, price: 800, minLevel: 8 },
  // Effects, titles, badges
  { type: "effect", name: "Poof", payload: { effect: "poof" }, price: 200 },
  { type: "effect", name: "Sparkle", payload: { effect: "sparkle" }, price: 300 },
  { type: "effect", name: "Confetti", payload: { effect: "confetti" }, price: 500, minLevel: 3 },
  { type: "title", name: "Early bird", payload: { text: "Early bird" }, price: 100 },
  { type: "title", name: "Iron regular", payload: { text: "Iron regular" }, price: 0, gating: { type: "visits", value: 50 }, description: "Earned with 50 visits." },
  { type: "title", name: "Streak master", payload: { text: "Streak master" }, price: 0, gating: { type: "streak_weeks", value: 12 }, description: "Earned with a 12-week streak." },
  { type: "title", name: "Founding member", payload: { text: "Founding member" }, price: 500, stock: 50, description: "Only 50 will ever exist." },
  { type: "badge", name: "Star", payload: { text: "★ Star" }, price: 120 },
  { type: "badge", name: "Lightning", payload: { text: "⚡ Fast" }, price: 160 },
];

/** The old coin price of an item decides the level it now unlocks at. Same tiers as the migration that converted the live catalog. */
export const levelForPrice = (price: number): number | null => (price <= 0 ? null : price <= 100 ? 2 : price <= 200 ? 3 : price <= 300 ? 4 : price <= 400 ? 5 : price <= 500 ? 6 : price <= 800 ? 8 : 10);
