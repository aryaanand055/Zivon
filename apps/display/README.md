# Entrance screen (virtual gym display)

The page the studio PC shows next to the entrance device. It lists everyone inside right now and animates real check-ins and check-outs.

- **Build:** `pnpm --filter @zivon/display build`. The API then serves the build, so the studio PC needs nothing else.
- **Open:** Settings > Entrance screen shows the secret link (`/display/<token>`). Open it full screen. Making a new link switches the old one off.
- **Data:** `/api/display/<token>/snapshot` (everyone inside, rebuilt every 20 s and on every reconnect, no replays) and `/api/display/<token>/stream` (live events). Only a look seed, a staff tag, an optional name and a discreet notice are sent; no phone, email, ids or reasons.
- **Dev:** `pnpm --filter @zivon/display dev` proxies `/api` to the API; open `/?token=<token>`. `gym.html` is the scripted demo of the scene.
- **Look:** until wardrobe choices exist (Phase 6), each person's character is picked from a seed made from their id, so it stays the same on every visit.
