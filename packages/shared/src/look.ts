// Character look, as plain data. The generator (apps/display/src/gym/blocky.js) turns these options into a 3D character.
// The lists below must match blocky.js; the API tests check that they do.

export const SKINS = [0xffdbb4, 0xf1c27d, 0xe0ac69, 0xc68642, 0x8d5524, 0x5c3a21];
export const BUILDS = ["slim", "regular", "broad"] as const;
export const HAIR_STYLES = ["none", "short", "spiky", "long", "buns", "mohawk", "afro", "ponytail", "bob", "curly", "sideswept", "pompadour", "braids", "messy", "pigtails", "topknot", "undercut", "sidepart", "quiff", "crew", "flattop", "slickback", "caesar", "bowl", "bluntbob", "pixie", "wavylong", "straightlong", "shoulderwave", "curlybob", "shaggy", "buzz"];
export const MUSTACHES = ["none", "chevron", "handlebar", "pencil", "walrus", "toothbrush"];
export const BEARDS = ["none", "stubble", "goatee", "soulpatch", "full", "chinstrap", "vandyke", "circle"];
export const HAIR_COLORS = [0x1b1b1b, 0x3b2a20, 0x7a4a21, 0xd9a441, 0xe74c3c, 0x8e44ad, 0x2980b9, 0xdddddd];
export const FACES = ["joy", "laugh", "content", "excited", "wink", "smirk", "determined", "focused", "tired", "surprised", "cheeky", "proud", "love", "shy", "playful", "fierce", "grin", "beaming", "giggle", "smug", "sassy", "sneaky", "confident", "worried", "nervous", "sad", "teary", "happytears", "grumpy", "annoyed", "pouty", "bored", "sleepy", "dizzy", "thinking", "curious", "confused", "starstruck", "dreamy", "blissful", "relieved", "hyped", "gasp", "cheer", "kiss", "mischief", "deadpan", "chuckle", "sweet", "skeptical"];
export const TOPS = ["tee", "tank", "crop", "polo", "jersey", "longsleeve", "hoodie", "zip"];
export const TOP_DESIGNS = ["none", "stripes", "block", "racing", "logo", "star", "heart", "pocket", "sleeves"];
export const BOTTOMS = ["shorts", "bike", "capri", "pants", "joggers", "tights", "skirt"];
export const BOTTOM_DESIGNS = ["none", "stripe", "cuff", "pocket", "twotone", "knee"];
export const DRESSES = ["none", "aline", "sporty", "overalls", "jumpsuit"];
export const SHOES = ["sneaker", "hightop", "boots", "sandals", "slides", "barefoot"];
export const ACCESSORIES = ["headband", "glasses", "sunglasses", "chain", "cap", "beanie", "headphones", "bandana", "earrings", "towel", "belt", "sweatband", "gloves", "watch", "backpack"];
export const ENTRANCES = ["walk", "run", "jump", "dance", "slide", "pop"];
export const EXITS = ["walk", "run", "jump", "dance", "moonwalk", "pop"];
export const EFFECTS = ["sparkle", "confetti", "poof"];
/** Colours a catalog item may use (kept small so items stay consistent). */
export const PALETTE = [0x1b1c1f, 0x2f3237, 0xe9dfcb, 0x6b7a5a, 0x23324a, 0x7a2e35, 0xd2bf9c, 0x4d5b66, 0xc9a24b, 0xb8694a, 0x3f8cff, 0xff5a5f, 0x2ecc71, 0xf5b700, 0xab47bc, 0x26c6da, 0xff7043, 0x111827, 0xffffff, 0xf472b6];

export interface Appearance { skin: number; build: string; hair: string; hairColor: number; face: string; mustache?: string; beard?: string; beardColor?: number }
export const DEFAULT_APPEARANCE: Appearance = { skin: SKINS[1], build: "regular", hair: "short", hairColor: HAIR_COLORS[1], face: "joy" };

export const ITEM_TYPES = ["outfit", "accessory", "shoes", "animation", "effect", "title", "badge"] as const;
export type ItemType = (typeof ITEM_TYPES)[number];

/** Returns an error message, or null when the base look is valid. */
export function appearanceProblem(a: Partial<Appearance>): string | null {
  if (a.skin !== undefined && !SKINS.includes(a.skin)) return "Unknown skin tone";
  if (a.build !== undefined && !(BUILDS as readonly string[]).includes(a.build)) return "Unknown build";
  if (a.hair !== undefined && !HAIR_STYLES.includes(a.hair)) return "Unknown hair style";
  if (a.hairColor !== undefined && !HAIR_COLORS.includes(a.hairColor)) return "Unknown hair colour";
  if (a.face !== undefined && !FACES.includes(a.face)) return "Unknown face";
  if (a.mustache !== undefined && !MUSTACHES.includes(a.mustache)) return "Unknown moustache";
  if (a.beard !== undefined && !BEARDS.includes(a.beard)) return "Unknown beard";
  if (a.beardColor !== undefined && !HAIR_COLORS.includes(a.beardColor)) return "Unknown beard colour";
  return null;
}

const inList = (v: unknown, list: readonly (string | number)[]) => list.includes(v as never);
/** Checks what a catalog item carries. Returns an error message or null. */
export function payloadProblem(type: string, p: Record<string, unknown>): string | null {
  switch (type) {
    case "outfit": {
      if (p.top !== undefined && !inList(p.top, TOPS)) return "Unknown top";
      if (p.topDesign !== undefined && !inList(p.topDesign, TOP_DESIGNS)) return "Unknown top design";
      if (p.bottom !== undefined && !inList(p.bottom, BOTTOMS)) return "Unknown bottom";
      if (p.bottomDesign !== undefined && !inList(p.bottomDesign, BOTTOM_DESIGNS)) return "Unknown bottom design";
      if (p.dress !== undefined && !inList(p.dress, DRESSES)) return "Unknown dress";
      for (const k of ["topColor", "designColor", "bottomColor", "bottomDesignColor"]) if (p[k] !== undefined && !inList(p[k], PALETTE)) return `Colour for ${k} is not in the palette`;
      return Object.keys(p).length ? null : "An outfit needs at least one part";
    }
    case "shoes":
      if (!inList(p.shoes, SHOES)) return "Choose a shoe style";
      if (p.shoeColor !== undefined && !inList(p.shoeColor, PALETTE)) return "Shoe colour is not in the palette";
      return null;
    case "accessory":
      if (!inList(p.accessory, ACCESSORIES)) return "Choose an accessory";
      if (p.accColor !== undefined && !inList(p.accColor, PALETTE)) return "Accessory colour is not in the palette";
      return null;
    case "animation":
      if (p.entrance !== undefined && !inList(p.entrance, ENTRANCES)) return "Unknown entrance";
      if (p.exit !== undefined && !inList(p.exit, EXITS)) return "Unknown departure";
      return (p.entrance === undefined) === (p.exit === undefined) ? "Set either an entrance or a departure" : null;
    case "effect":
      return inList(p.effect, EFFECTS) ? null : "Choose an effect";
    case "title": case "badge":
      return typeof p.text === "string" && p.text.trim().length >= 2 && p.text.length <= 24 ? null : "Text must be 2 to 24 characters";
    default: return "Unknown item type";
  }
}

export interface Equipped { outfit?: string | null; shoes?: string | null; effect?: string | null; title?: string | null; badge?: string | null; accessories?: string[] }
export interface ItemData { id: string; type: string; payload: Record<string, unknown> }

/** The character generator's options: the base look with equipped items laid over it. */
export function buildLook(base: Partial<Appearance> | null | undefined, equipped: Equipped | null | undefined, items: ItemData[]): Record<string, unknown> {
  const byId = new Map(items.map((i) => [i.id, i]));
  const look: Record<string, unknown> = { ...DEFAULT_APPEARANCE, ...(base ?? {}), accessories: [] as string[] };
  const eq = equipped ?? {};
  for (const slot of ["outfit", "shoes"] as const) {
    const it = eq[slot] ? byId.get(eq[slot]!) : undefined;
    if (it && it.type === slot) Object.assign(look, it.payload);
  }
  const acc: string[] = [];
  for (const id of eq.accessories ?? []) {
    const it = byId.get(id);
    if (it && it.type === "accessory") { acc.push(it.payload.accessory as string); if (it.payload.accColor !== undefined) look.accColor = it.payload.accColor; }
  }
  look.accessories = acc;
  return look;
}
