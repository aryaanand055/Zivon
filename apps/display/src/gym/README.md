# Virtual gym (procedural 3D)

Characters and the gym scene are generated in code (three.js), no GLB files.

- `blocky.js` character generator: `buildCharacter(options)`, `randomOptions(rnd,{premium:true})`, option lists (hair, faces, tops, dresses, shoes, accessories), plus animations/entrances/exits/effects re-exported from `anims.js`.
- `scene.js` two-floor gym world (equipment, activity spots, nav grid, lift between floors).
- `gym.js` `Gym` director: `checkIn({id,role,options,entrance,notice})`, `checkOut(id,{exit})`, `addInside`, `counts()`, `labels()`, `update(dt)`.
- `viewer.js` + `../../gym.html` dev viewer with a scripted demo (`?pre=40&seed=3`).

Design notes: docs/planning/3d-models.md. Staff avatars are gold-tagged and not counted in occupancy. Not yet measured on a real GPU.
