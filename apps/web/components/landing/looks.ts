/**
 * Characters on the public page are dressed for training: tanks, jerseys and tees with sporty trims,
 * shorts, joggers or tights, trainers, sweatbands and headbands. Coaches wear the black studio polo.
 * Everything else (face, hair, build) stays random so the crowd still looks varied.
 */
const EMBER = 0xe2693b, CREAM = 0xe9dfcb, INK = 0x1b1c1f, STEEL = 0x4d5b66, NAVY = 0x23324a, SAGE = 0x6b7a5a;

export function sportyOptions(Z: any, rnd: () => number, coach = false) {
  const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)];
  const o = Z.randomOptions(rnd, { premium: true });
  o.dress = "none";
  o.build = pick(["slim", "regular", "broad", "broad"]);
  o.shoes = pick(["sneaker", "sneaker", "hightop"]);
  o.shoeColor = pick([0xf5f5f5, 0xf5f5f5, EMBER, 0x1f2937]);
  if (coach) {
    Object.assign(o, { top: "polo", topColor: 0x111827, topDesign: "none", designColor: 0xffd23f, bottom: "joggers", bottomColor: 0x1f2937, bottomDesign: "stripe", bottomDesignColor: EMBER, accessories: ["watch"] });
    return o;
  }
  o.top = pick(["tank", "tank", "tee", "jersey", "crop"]);
  o.topColor = pick([INK, CREAM, EMBER, NAVY, STEEL, SAGE]);
  o.topDesign = pick(["racing", "stripes", "block", "none"]);
  o.designColor = o.topColor === CREAM ? INK : pick([CREAM, EMBER]);
  o.bottom = pick(["shorts", "shorts", "bike", "joggers", "tights"]);
  o.bottomColor = pick([0x2b2f3a, 0x1f2937, 0x111827, 0x374151]);
  o.bottomDesign = pick(["stripe", "stripe", "none"]);
  o.bottomDesignColor = pick([CREAM, EMBER]);
  o.accessories = [pick(["sweatband", "headband", "headphones", "towel", "gloves"]), ...(rnd() < 0.4 ? ["watch"] : [])];
  o.accColor = pick([EMBER, CREAM, INK]);
  return o;
}
