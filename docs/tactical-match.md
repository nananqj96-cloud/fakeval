# Local Tactical Match

openVaim now opens its local tactical launcher on startup. It adds an experimental top-down 5v5 CPU match alongside the original open-aim trainer; the original trainer and its Three.js map/model loader remain available at **Open Original Aim Trainer** (`/aim`).

## Match controls

- **W A S D** — move; **mouse** — aim; **left click** — fire; **R** — reload.
- **B** — open the pre-round buy menu; **Space** — skip the buy timer.
- **Hold E** at a site to plant while carrying the Spike.
- **Insert** — open/close the local cheat panel; **hold right mouse** to engage aim assist.
- **Escape** closes an open panel.

The match creates the player plus four friendly CPU actors and five enemy CPU actors. Bot actors move toward map sites, acquire opposing actors, fire, take damage, and can eliminate one another. Round outcomes include eliminations, a planted Spike timer, and CPU defusing. Weapons, shields, and utility use match credits. The built-in inventory uses existing open-aim collection images and writes the same local-storage skin selections that the original trainer reads.

## Maps and scope

The match's map selector and tactical background use the included open-aim map cover/minimap assets. The original `/aim` experience continues to use the real bundled 3D maps and existing loader. The experimental match is a **2D top-down simulation**, not an implementation of VALORANT's proprietary 3D gameplay, navigation, hitboxes, or networking. Bot movement uses simplified waypoint behavior over the real map image rather than collision-aware pathfinding. ESP and aim assist apply to the local simulation's CPU actors only.

The source project is MIT licensed; retain `LICENSE` and the upstream credits when redistributing.
