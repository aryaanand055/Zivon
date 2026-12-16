---
name: 3d-models
description: Plan for 3D characters, rigs, animations, sourcing and display budget
---
# Zivon 3D Models Plan (draft v0.1, 2026-12-14)

**Status:** Draft for Arya's review. Prices are rough and must be verified before buying anything.

## Decisions (Arya, 2026-12-14)
- Look: **cute, chunky, simple**. Low resource use is a priority.
- Sourcing: **existing customisable 3D models only** (no commissioning, no custom build).
- No Zivon-branded look needed; generic is fine. Staff are distinguished only by uniform colour and tag.

## Recommendation (short)
Use a **free CC0 chunky low-poly modular character kit** (Quaternius or KayKit) with one shared rig and animation set. If the free kits lack enough outfit variety later, add **paid modular packs** (about $30-$200 each) after checking the licence allows serving GLBs to browsers. Do not depend on hosted avatar services: Ready Player Me has shut down.

## Original kit pick (superseded by preview test above) (Arya approved the "neutral base + many hairstyles/faces/bodies" direction, 2026-12-14)
All three are by Quaternius, all **CC0** (commercial use OK, no credit needed), glTF/GLB available, same humanoid rig, so they work together.

| Kit | Gives us | Notes |
|---|---|---|
| [Universal Base Characters](https://quaternius.com/packs/universalbasecharacters.html) | 6 base bodies (Superhero, Regular, Teen proportions; male and female), 20 hairstyles, eye/skin colour shaders in Source version | Average ~13k triangles per character, which is above our 3-6k budget: needs decimating in Blender or a lower LOD for far characters. Free "Standard" part plus paid "Source" (Patreon credits, about $10-$20/month for one month is enough). |
| [Modular Character Outfits - Fantasy](https://quaternius.com/packs/modularcharacteroutfitsfantasy.html) | 12 outfits from 62 modular parts, 3 texture variants each, built for the Base Characters' heads | Fantasy theme, so only partly gym-like; use as wardrobe items, plus recolour. We still need gym wear (tops, shorts, shoes) from another CC0 pack or a few simple Blender-made parts. |
| [Universal Animation Library](https://quaternius.com/packs/universalanimationlibrary.html) | 120+ animations (locomotion, sitting, emotes, combat), GLB, same rig | Names listed do not include dance/wave/flex/high-five; UAL 2 or Mixamo may fill gaps. Check the pack contents before committing. |

**Backups:** [Amir Low Poly Modular Characters](https://ahmedamirdev.itch.io/amir-low-poly-modular-characters) (modular head/torso/legs, hats, glasses, backpacks, 17-39 animations, CC-BY 4.0 so credit required, about $8-$10 for the bigger tiers) and [M3-org CharacterStudio](https://github.com/M3-org/CharacterStudio) (MIT, open-source web character editor that can merge meshes to one draw call; assets licensed separately, VRM-focused, so more work). Character Studio by wawasensei is a GLB web editor; its licence is unclear, so not chosen.

**Caveat:** Quaternius characters are stylised but not strictly "cute chunky". Before we commit, look at the characters in the Phase 0 spike. If too slim, use the Superhero/Teen proportions and scale head and limbs in the shader or skeleton, or switch to the Amir kit.

**Estimated cost:** $0 to about $30 (one or two Patreon months for the Source versions). 

## DIRECTION CHANGE (Arya, 2026-12-14): Claude generates blocky characters in code
Free kits were too realistic/heavy, so characters are generated procedurally from rounded boxes (Minecraft-like, square faces). Source: `3d-preview/blocky/blocky.js` (three.js), preview: `3d-preview/preview.html`.
- **Options (v0.3):** 6 skin tones, 3 builds, free height and width (0.8-1.3), 8 hairstyles, 12 faces (eyes with pupils and highlights; mouths: smile, open, grin, smirk, frown, flat), 8 tops, 9 shirt designs, 7 bottoms (shorts, bike, capri, pants, joggers, tights, skirt), 6 pant designs, 4 dresses/overall styles (a-line, sporty, overalls, jumpsuit), 6 shoe types, 15 stackable add-ons (sunglasses, glasses, chain, cap, beanie, headphones, bandana, earrings, towel, belt, headband, sweatband, gloves, watch, backpack), free colours on each, staff chest badge.
- **Quality pass:** hands, soft bottom-shading per part, optional cartoon outline, bigger faces, ground shadow in the preview.
- **Animations (code-driven, 21 clips):** idle, walk, run, wave, goodbye, flex, dance, jump, celebrate, high-five, moonwalk, spin, plus gym moves: squat, bicep curl, overhead press, shadow-boxing, jumping jacks, stretch, sit, drink water, clap. Source: `blocky/anims.js`.
- **Entrances (6, unlockable):** walk in + wave, sprint in + flex, hop in + celebrate, dance in, slide in, pop in. **Departures (6):** wave and walk out, sprint out, hop out, dance out, moonwalk out, poof out (spin and shrink). Each is a function `fn(character, t, {from,to,face})` plus a duration and optional effects, so the display just feeds it the clock.
- **Effects:** sparkle, confetti, poof (small cube particles, no textures). Pair high-five: `highFivePair(a, b, meetingPoint, t)`.
- Clips: `3d-preview/animations/` (GIF and MP4).

## Gym scene (v0.1, 2026-12-15)
Source: `blocky/scene.js` (world + navigation), `blocky/gym.js` (director), viewer `gym.html`. Clips and stills in `3d-preview/gym/`.
- **Two diorama floors side by side** (14 x 10 units each). The camera pans between them, because stacking them would hide floor 1 from an isometric view. Floor 1 has an entrance door, front desk, cardio row, rack and weights area, mats, punch bag, lounge with cooler, plants and stairs. Floor 2 has the same zones with more bikes and a second punch bag.
- **49 activity spots** (24 on floor 1, 25 on floor 2): treadmill (run/walk), bike (cycle), squat rack (squat/press/curl with dumbbells), bench (sit/curl), dumbbell rack, mats (stretch/jumping jacks/squat), mirror (flex), punch bag, cooler (drink with bottle), lounge (sit). Staff have a desk spot (front desk) and a trainer who wanders and claps/waves.
- **Director API:** `gym.checkIn({id, role, options, entrance, notice})`, `gym.checkOut(id, {exit})`, `gym.addInside({...})` (used to rebuild the scene on reconnect), `gym.update(dt)`, `gym.counts()`, `gym.labels()`. People walk in with an entrance animation, take a free spot via A* paths, do an activity for 14-38 s, move on, high-five neighbours now and then, and leave with an exit animation. When floor 1 has 2 or fewer free spots, new arrivals use the stairs to floor 2.
- **Camera:** auto mode pans to floor 2 for 5 s every 14 s when anyone is up there; can be pinned to a floor.
- **Staff tag** is a DOM label above the head (front desk, trainer); a subtle notice appears at the door for flagged scans ("Please see the front desk"). Member names stay hidden.
- **Cost with 36 members + 2 staff:** about 115k triangles and 201 draw calls with outlines, about 67k and 112 without. Scene geometry is a single merged mesh (about 18k triangles per floor pair).
- **Not done yet:** real WebSocket wiring, device-token page, name opt-in labels, milestone celebration, day/night, sound, performance test on the studio PC.
- **Cost:** about 3,300 triangles and 7 draw calls per character; with the optional outline about 6,500 and 13. 50 characters: about 164k triangles and 351 draw calls (about 328k and 651 with outline). Outline is a flag, so it can be turned off on a weak GPU.
- **Integrity check:** `3d-preview/conn.mjs` verifies every piece touches the body across 18,552 combinations (0 loose parts). Run it after any change to the generator.
- Because characters are code, the display imports the generator from `packages/shared` and needs no model files; wardrobe items are option values (data), not GLB files. GLB export remains possible later.
- Known rough edges: mohawk and ponytail shapes, staff tag floats, no entrance/departure effects, no second-floor props yet.
- Real fps must be measured on the studio PC (screenshots ran on a software renderer).

## Earlier test of free kits (superseded, kept for the record)

Built a three.js preview from the three free Standard zips in `Zivon Software/3d zips` ([screenshots](/mnt/project-files/3d-preview/shot4.png), [50 characters](/mnt/project-files/3d-preview/shot50.png)).
- **Technically works:** same 65-bone rig across bodies, outfits and the 43 animations; hair attaches to the head bone; animations include idle, walk, jog, sprint, dance, talking idle, sitting, jump (no wave/flex/high-five).
- **Look fails:** the free Standard bodies are 2 realistic, muscular adult characters (Superhero male/female), not cute/chunky. The free kit has only 2 bodies, 6 hairstyles, no face options, and fantasy outfits.
- **Too heavy:** about 14-15k triangles per body (hair 1-3k more, outfits 8-26k) and 2k-4k textures (about 105 MB of assets for the preview). 50 characters is about 830k triangles, roughly 4x our budget, and Quaternius outfit textures are 4096 px.
- Verdict: use Quaternius only for its animation library (retargeting to a chunky rig is possible but needs Blender work). Look for a chunky low-poly modular kit instead.

## Candidates for a chunky look (not yet tested)
| Kit | Notes |
|---|---|
| [KayKit Adventurers](https://kaylousberg.itch.io/kaykit-adventurers) | CC0, chunky low-poly, 5 characters free (8 for $7.95+), glTF/FBX, one 1024 px gradient atlas, basic animations (more in KayKit Character Animations). Page does not mention swappable hair/faces. Fantasy theme. |
| [Kenney Character Assets](https://kenney.itch.io/kenney-character-assets) | CC0, 4 models, 75 skins, 40 accessories, 17 animations. FBX/Blend only (no glb on page), full pack currently unavailable (free sample is 1 model, 4 skins). Very light and simple. |
| [Amir Low Poly Modular Characters](https://ahmedamirdev.itch.io/amir-low-poly-modular-characters) | CC-BY 4.0 (credit), modular head/torso/legs plus hair, hats, glasses, backpacks, 17 animations free (39 paid ~$8). glTF/FBX. |

Next step: download these three free versions, test the same preview, and pick the one with the best hair/face/body variety.

## 1. Art style
- Stylised low-poly, slightly chunky/chibi proportions. Reads well from an isometric camera at small size, hides animation imperfections, and is cheap to render for 50+ characters.
- Flat or lightly gradient-shaded materials (toon/unlit-ish), one shared palette texture per outfit part. Consistent style is more important than detail.
- Staff avatars: same body kit, but a fixed uniform (colour-coded top), a floating "STAFF" / "TRAINER" tag, and a subtle outline or badge so they are never confused with members.

## 2. What we need

### Characters (one shared skeleton)
- **One humanoid rig** for all characters (same skeleton, same bone names), so every animation works on every outfit.
- **Modular parts** swapped at runtime, all skinned to that skeleton: body (2-3 builds), head/hair (8-10 styles), skin tones (palette swap, not new meshes), tops, bottoms, shoes, accessories (caps, headbands, glasses, gloves, bags).
- Launch set (Phase 5): 2 default characters plus staff uniform. Wardrobe set (Phase 6): ~20-30 items across outfits, accessories, shoes.
- Effects (aura, sparkles, trails) are particle/shader effects, not models.
- Titles and badges are 2D UI, not models.

### Animations (from PRD 2.3 and screens C)
Core loops: idle, walk, run. One-shots: wave, flex, dance, jump, high-five (two-character, needs paired timing), celebration, goodbye. Gym flavour for ambient life: treadmill run, lift/curl, squat, stretch, sit/rest, drink water. Entrance and departure are built from walk + one-shots + effects, with 3-4 unlockable variants to start.
Total about 20-25 clips, ~1-2 seconds each, authored once on the shared skeleton.

### Environment and props
Gym floor and second floor, walls, equipment (treadmills, racks, benches, mats, mirrors), plants, desk, entrance door, a lift/stairs for floor switching. Modular tiles so the layout can grow. Low-poly equipment packs are plentiful and cheap.

### Merchandise
Optional: a 3D preview of merch is not needed; use photos.

## 3. Technical format
- **GLB (glTF 2.0)**, one file per part, Draco or meshopt compression, textures as KTX2/WebP, shared atlas where possible.
- One skeleton, animations stored in a separate shared GLB, retargeted/applied at runtime. Parts exported with the same skeleton and bind pose.
- Naming convention and a small manifest JSON (item id, slot, file, unlock condition) so the store (B17) links catalog items to GLBs. Files live in Cloudflare R2, cached by the browser; the display preloads everything on boot.
- Extra clothing hides body parts underneath (mask by slot) to avoid clipping; define slots now: head, hair, top, bottom, shoes, hand, back, face.
- Rendering: use skinned meshes with GPU instancing is hard with per-character outfits, so budget per character instead (below). Merge each character's parts after load if draw calls become a problem.

## 4. Sourcing options

| Option | Cost (rough) | Licence | Fit |
|---|---|---|---|
| **Free CC0 low-poly packs** (Quaternius, Kenney, KayKit; see sources) | Free | CC0: commercial use, no credit needed | Best for prototype and maybe launch. Quality good, but modular outfit swapping varies by pack; may need Blender work to share one skeleton. |
| **Paid asset packs** (Synty POLYGON, Unity/Fab/itch.io, Sketchfab store) | ~$30-$200 per pack | Per-pack licences; some forbid redistributing source files, which matters because GLBs are served to browsers. Check each licence says web/real-time use is allowed. | Fast, consistent. Synty-style modular kits are good but licence check needed for browser delivery. |
| **Mixamo animations** | Free | Free for commercial projects, but you can't redistribute the animation files standalone. Shipped inside a product is generally accepted; confirm. | Good for filling gaps (dance, flex, run). Retarget to our rig in Blender. |
| ~~Commission a custom kit~~ (ruled out for now) (freelance 3D artist, India or global) | ~$1,500-$6,000 for a full modular set with rig and 20 animations; ~$50-$150 per extra outfit | Work-for-hire, you own it (put in contract) | Best long-term: unique brand, built to our slots. Do after pipeline is proven. |
| **Avatar creator services** (Avatar SDK/MetaPerson, Genies etc.) | Subscription | Vendor terms, vendor lock-in | Not recommended: realistic style, recurring cost, platform risk (Ready Player Me is gone). |
| **AI-generated 3D** (text/image-to-3D) | Cheap | Varies | Not for characters: no clean rig or topology. Maybe props. |
| **Build in-house in Blender** | Staff time | Yours | Only if the team has a 3D artist. |

## 5. Performance budget (entrance display PC)
Assumption: a modest PC with an integrated or entry GPU, 1080p screen, Chrome kiosk, target 30 fps minimum (60 preferred). Real numbers come from the Phase 0 spike on the actual PC.
- Concurrent characters: design for ~50 on screen (second floor spreads load, since screens say it appears when full).
- Per character: ~3,000-6,000 triangles total, 1 skinned mesh (merged), ~20-30 bones, one 256-512 px shared texture/palette.
- Scene: under ~300k triangles total, under ~150 draw calls, equipment instanced, static scene baked/merged.
- Animation cost is the main CPU load: update far/idle characters at reduced rate, share animation mixers where possible, cap simultaneous one-shot effects.
- Memory: each outfit part under ~100 KB compressed; whole preloaded set under ~50 MB.
- Shadows: simple blob shadows, no real-time shadow maps. No post-processing except maybe light bloom for effects.
- Fallback: a "low" quality flag (fewer ambient animations, hide effects) if fps drops.

## 6. Plan and ownership
1. **Now (Phase 0 spike):** pick one CC0 character pack, get one character with swappable top + idle/walk running in R3F with an isometric camera, load 50 copies on the studio PC, record fps.
2. **Define the contract:** skeleton, slots, naming, manifest, poly budgets (this doc, then a short asset guide).
3. **Phase 5:** 2 default characters, staff look + tag, walk/enter/leave, ~8 core animations, gym props and two floors.
4. **Before Phase 6:** decide commission vs continue free packs, based on how the spike looks. Commission brief written from sections 1-3.
5. **Phase 6+:** grow the wardrobe in batches of ~10 items; each item = GLB + thumbnail + manifest entry via the admin upload (B17).

## Open questions for Arya
1. Do you want members to pick body build/gender at start, or one neutral base with many hairstyles and outfits (simpler, recommended)?
2. What are the studio PC's GPU and the screen resolution? (Sets the real performance budget in the Phase 0 spike.)
3. Is a small budget (about $100-$300) for paid packs OK if free kits run short?
4. Is Phase 5 launching with 2 default characters and a few animations, wardrobe coming in Phase 6, OK?

## Sources
- Ready Player Me discontinued, alternatives: https://genies.com/blog/ready-player-me-discontinued-alternatives and https://avatarsdk.com/blog/2026/08/31/avatar-platforms-2026-whos-alive-whos-gone/
- KayKit (CC0): https://kaylousberg.itch.io/kaykit-adventurers and https://opengameart.org/content/kaykit-character-animations
- Quaternius (CC0): https://opengameart.org/content/all-cc0-uploader-quaternius
- Synty FAQ: https://syntystore.com/community/faq
- Mixamo licensing FAQ: https://community.adobe.com/t5/mixamo-discussions/mixamo-faq-licensing-royalties-ownership-eula-and-tos/td-p/13234775

Note: search results only gave titles, so licence and price details above are from general knowledge and need verifying on each source before purchase.

## Zivon Fitness reference (Google Images, 2026-12-15)
- Brand: black and gold. Logo is a gold swoosh Z on dark. Signage is black with yellow-gold lettering; the entrance has marquee bulb letters.
- Indoor: warm oak plank floor, charcoal and black walls, gold-framed mirrors, vertical wood slat feature panels, lattice-pattern windows, plants, ring and spot lighting, black rubber plate-loaded racks with a red rope accent, treadmills lined up along the windows.
- Studio room: oak floor, colourful abstract art panels, exercise balls.
- Outdoor: turf lane with cones, black padded steps, a rig and palms.
- Scene direction: darker moody palette, warm oak, gold accents, soft shadows, standard PBR materials instead of flat colours.

## Gym scene v0.2 (premium rebuild, 2026-12-15)
- Replaces the pastel diorama. Floor is 20x12 units, dark charcoal walls with gold trim, warm oak floor, ACES tone mapping, soft shadows, matte/leather/brushed-metal/gold/mirror materials, muted outfit palette.
- Floor 1: ZIVON bulb-letter logo over a slatted-wood reception, mirrors over the cardio row, living green wall, paintings, lattice window, plants and a leather sofa. Floor 2: an empty indoor studio room with mirrors, paintings, mats, balls and bags.
- Files: /mnt/project-files/3d-preview/gym.html (viewer), blocky/scene.js, blocky/gym.js. Old v1 kept as blocky/scene_v1.js.
- Perf note: still measured on a software renderer only; real GPU test on the studio PC is open.

## Gym scene v0.3 (2026-12-15)
- Floor 1 is now 36x20 (3x the old 20x12 area) with about 62 activity spots: 6 treadmills, 4 bikes, 3 ellipticals, smith machines, cable stations, lat pulldowns, leg presses, 3 squat racks with benches, dumbbell racks, plyo boxes, kettlebell rack, yoga corner, 3 punch bags, juice bar and lounge. More paintings and a lattice window on the walls.
- Staircase removed; floors are linked by a lift door on each west wall (people walk in, poof, appear on the other floor).
- Floor 2 is 32x12: same width as before, longer. Mats, balls, bags, benches, mirrors, paintings.
- Camera zoom changes per floor. Software-render timing only; real GPU test still open.

## Faces v1 (2026-12-16)
- 50 painted expressions (apps/display/src/gym/faces.js) replace the box-built faces: one smooth anti-aliased texture on a plane in front of the head, cached and shared, so nothing on the face is sub-pixel geometry that can shimmer.
- Blink every 2.4-6 s, small side glances during blinks, expression changes go through a blink. Expressions follow activity (run, lift, stretch, social, entrance/exit, front-desk notice, tired late in hard sets). Each person has a resting face.
- Old face ids map onto the new set (LEGACY in faces.js).
