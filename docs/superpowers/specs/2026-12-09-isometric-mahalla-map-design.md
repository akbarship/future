# Isometric mahalla map: design

Date: 2026-12-09. Status: waiting for the user's approval. The launch waits for this work (the user's choice).

## Why

The current mahalla is a flat, front-on night scene (`web/src/scene/MahallaScene.tsx`: four rows stacked toward a horizon). The user finds it flat and wants it to feel like a **city-builder game**. That means a town seen from above at a fixed isometric angle that you can move around, where every friend is a real house on a real plot.

The user picked the **explorable map** from three mockups: a fixed diorama, an explorable map, and a diorama with zoom. The mockups are in `.superpowers/brainstorm/132502-1796827942/content/iso-options.html`. Mockup B is the reference for the look.

## Goals

- Replace the scene everywhere it appears: Create, Play (intro and reveal), the Dashboard background and the story card.
- Isometric top-down view (2:1 tiles), with a fixed camera angle and no rotation.
- Drag to pan and pinch or wheel to zoom. A "Mening hovlim" button returns to the owner's hovli.
- Every neighbour gets a plot. The "+N" overflow chips go away.
- Score still decides distance. The owner's hovli is in the centre, and the tiers fill bands outward: `nextdoor`, then `street`, `mahalla`, `far`.
- Milestones (Choyxona, Novvoyxona, Bozor, Maydon) are real buildings on the map. Unbuilt ones are dashed outlines with "N qo'shni qoldi".
- Signs of life: chimney and tandir smoke, people walking on the ring road, street lamps, falling snow, string lights in the owner's yard.
- Smooth on cheap Android phones inside Telegram with 300+ neighbours.
- All five skins look clearly different from above, because skins are the paid product.

## Non-goals

- Rotating the camera, a day/night cycle, sound.
- Owners placing or moving buildings, and buying decorations. This might be a later way to make money; not now.
- A 3D library (three.js and the like), or raster or generated images.
- Changes to scoring, tiers, milestones, wishes or payments.

## Anti-goals (a failure even if it works)

- Anything that looks like the competitor Archa: no tree as the hero, no Santa, no copied screens. Snow and winter are fine. Background trees are fine.
- Fortune-telling motifs, or emoji used as artwork.
- A friend sees any neighbour's name, photo or score. Today only counts per tier reach a friend (`crowd`), and that stays true.
- Pan or zoom fights the bottom sheet, or a drag closes the Mini App.
- Jank: the map stutters while you pan on a mid-range Android phone.
- Houses moving or changing look between visits when nothing changed in the mahalla.

## Constraints

- Stack: Vite + React + TS in `web/`, shared code in `shared/`, Hono on Cloudflare Pages Functions, D1. No new runtime dependency is needed.
- The story card paints the scene onto a canvas as an SVG image (`web/src/lib/shareCard.ts` with `renderToStaticMarkup`). The card's scene must still be SVG with no external references (no photos, no web fonts it depends on).
- Palette and skins: `web/src/scene/palettes.ts` and `shared/skins.ts`. Skin ids and prices don't change.
- The Dashboard sheet (`web/src/components/Sheet.tsx`) owns drags that start on its handle or peek. `initTelegram` already calls `disableVerticalSwipes`.
- Migrations are append-only. **No migration is expected**: everything needed is already in `attempts`.
- UI text is Uzbek (Latin) and addresses the user as "siz". The user proofreads it.

## Approaches considered (rendering)

1. **Hand-built SVG from a pure geometry module (chosen).** The style matches the mockup and the current scene. The story card keeps working. It adds no dependency.
2. **Canvas 2D renderer.** Best for very large towns and easy to export, but the hit-testing and text are manual and the drawing code is new. It stays a **fallback** behind the same geometry module (see Performance).
3. **WebGL / three.js.** It would add about 150 KB of JS, makes the story card harder, and its only real gain is rotation, which we don't want. Rejected.

Product approaches: the user picked the explorable map (B) over the fixed diorama (A) and the diorama with zoom (C). The deadline cost was named, and the user chose to build the map first and then launch.

## Design

### 1. Layout: `shared/town.ts` (pure, tested)

`layoutTown(crowd: Record<TierId, number>)` returns the whole town as data:

- `size`: tiles across (the town is square), and `centre`.
- `owner`: the 3×3 hovli in the centre.
- `roads`: ring roads between tier bands, plus a cross of lanes (`x = centre`, `y = centre`) from the hovli outward. The owner's gate faces the front lane.
- `plots`: for each tier, an ordered list of tile coordinates. Index 0 is that tier's closest plot to the centre.
- `lots`: four 2×2 milestone lots at fixed spots relative to the bands. They are always near the centre, so they show at the default zoom.
- `empty`: a few dashed free plots in the `nextdoor` and `street` bands (an open-invitation cue).
- `decor`: trees, and lamp positions along roads.

Rules:

- The bands go outward in tier order, each one ring road apart.
- Each band has at least one ring. It grows by a ring when its plots run out.
- Within a band, plots are ordered by distance from the centre, then by a stable angle order. A seed from the mahalla code breaks ties, so the town isn't perfectly symmetric.
- **Stability:** the layout is a pure function of `(code, crowd)`. The same counts give the same town on every phone.
  - Houses don't move between visits unless someone moved in or an admin re-scored the mahalla.
  - When an inner band grows by a ring, the outer bands move one ring out. That is accepted: it happens only when a new neighbour arrives, which reads as the town expanding.
  - (This replaces the earlier promise in chat that "houses never jump around".)

### 2. Who lives on which plot (slots)

- A neighbour's **slot** is their index within their tier, ordered by `attempts.id` (arrival order). Slot `i` of tier `t` lives on `plots[t][i]`.
- The house look comes from `seed = hashString(code:tier:slot)`. The owner and friends then see identical houses, and no attempt id or Telegram id leaves the server.
- **Owner (Dashboard):** `GET /me/mahalla` already returns `friends[]` with `seed = attempts.id` and `tier`. The client sorts by `seed` within each tier to get slots. To avoid the client relying on `seed = id`, add an explicit `slot` to each friend in the response (the server computes it).
- **Friend (Play):** gets `crowd` as today. **Server change:** `GET /mahalla/:code` (when the friend has played) and `POST /mahalla/:code/attempt` also return `slot`: the number of attempts in the same mahalla and tier with a smaller `id`. All other plots in that tier are drawn as anonymous houses.
- The attempt response's `crowd` includes the new attempt, so its slot is the last in its tier at that moment.
- Admin re-scoring can move a neighbour to another tier. They then take a new slot, and later slots in the old tier shift. This is rare and accepted.

### 3. Geometry: `web/src/scene/iso/`

- `project.ts`: tile `(x, y, z)` to screen. Tile width `TW`, height `TW/2`, heights in px at `TW = 40`, scaled.
- Builders return a **draw list**: plain data (polygons, circles, small text, groups with a hit id and depth key). They don't return React elements.
  - `house(seed, tier, pal)`: flat, gable or ayvon roof; snow; windows lit at random; a door from the palette; a chimney sometimes. Tier changes size a little; `far` is lower and simpler.
  - `hovli(owner, pal)`: courtyard walls, a carved gate on the front lane, the main house and a wing, a so'ri, a pomegranate tree, string lights, and a pin with the owner's initial.
  - `milestone(id, open, left, pal)`: open Choyxona (ayvon, so'ri, lights), Novvoyxona (tandir dome with smoke), Bozor (stalls with awnings), Maydon (basin and lamps). Locked ones are a dashed footprint with a ghost outline and a "N qo'shni qoldi" chip.
  - `ground`, `road`, `lamp`, `tree`, `emptyPlot`, and the edge of the town slab.
- Depth: sort by the object's centre `x + y`, as in the mockup. Multi-tile objects use their centre.
- **LOD:** below a zoom threshold, houses draw as plain boxes with a roof colour: no windows, chimneys or smoke.

### 4. Live view: `web/src/scene/TownMap.tsx`

- Renders the draw list as SVG.
  - Static layers: ground, roads, buildings.
  - An animated layer: smoke, walkers and lamp twinkle, all CSS or SMIL with no React re-render per frame.
  - A snow overlay as an HTML layer.
- **Camera:**
  - Pan and zoom by changing a CSS `transform` on the map group (GPU layer), not React state per frame. The state is written back when a gesture ends.
  - Zoom runs from "whole town fits" to about 4× the default.
  - Panning is clamped so the town can't be lost off-screen.
- **Gestures:**
  - One pointer pans and two pointers pinch; the wheel zooms on desktop.
  - A tap with under 8px of movement is a tap; a double-tap zooms in.
  - `touch-action: none` on the map. Drags that start on the sheet belong to the sheet.
- **Culling:** only objects whose box meets the viewport (plus a margin) are mounted. It is recalculated when a gesture ends and on a throttle while one runs.
- **Taps:**
  - Owner: a bubble with the name and tier label. The Telegram photo is optional, inside the bubble only.
  - Friend: tapping their own house shows their name and score. Tapping another house shows only "Qo'shni". Tapping the hovli shows the owner's name.
- **Camera presets:** `home` (the hovli with the nextdoor and street bands in view), `focus(slot)` and `fit`.
- **Props (replacing `MahallaScene`):** `{ code, owner, crowd, named?: friends with slot/name/photo/score, me?: {tier, slot, name}, skin, mode: "live" | "card" | "still", arriving?, focus? }`.
  - `"still"` is for Create (no gestures, a fixed home view).
  - `"card"` renders static SVG with no animation and no photos, for the story card.

### 5. Where it is used

- **Create:** `still` mode. The hovli and empty dashed plots around it. No gestures, so the page stays a simple form.
- **Play intro:** `live`. Anonymous houses from `crowd`. The camera starts at `home`. A hint chip: "Suring va kattalashtiring" (the user proofreads it).
- **Play reveal:** `live` with `arriving`. The camera glides from `home` to the friend's plot (about 1.2s), then the house drops in with a short bounce and a dust puff. It respects `prefers-reduced-motion`.
- **Dashboard:** `live`, full screen behind the sheet. "Mening hovlim" sits bottom-left above the sheet peek, with +/− zoom bottom-right. The skin preview still swaps the palette live. The "Savollarni yangilash" chip stays.
- **Story card:** `card` mode, a fixed framing.
  - The owner's card frames the hovli plus the nextdoor and street bands.
  - A friend's card frames the hovli and the friend's house, with the friend's house highlighted.
  - The canvas pipeline in `shareCard.ts` doesn't change apart from the scene size constants.

### 6. Skins from above (`palettes.ts` grows; no new skin ids)

Each skin keeps its wall, roof and door colours and its wall band (painted as a stripe on the front walls and the gate). The `backdrop` (horizon silhouette) is replaced by a top-view **frame** around the town and a **ground motif**:

- **Klassik:** poplar rows and soft hills beyond the town's edge. Plain snow ground.
- **Samarqand:** turquoise domes and a tiled square at the back corner. Blue-tile kerbs on roads.
- **Buxoro:** fort walls with round towers along the back edges. Brick pattern on lanes.
- **Xiva:** a clay city wall with towers around the whole town, which grows with it. A sandy ground tint.
- **Atlas:** ikat rugs on so'ris and roofs, and ikat stripes on the ring roads.

The skin preview swatches (`SkinSwatch`) become a small isometric tile of each skin.

### 7. Performance budget

- **Target:** steady panning at 300 neighbours on a mid-range Android Telegram WebView. The first paint of the Dashboard map is under 300 ms after the data arrives.
- **Check:** `scripts/seed-local.mjs` gets a 300-neighbour owner. Test on the user's phone.
- **Fallback:** if the SVG live view misses the target, swap `TownMap`'s renderer to a Canvas 2D one fed by the same draw list. The card stays SVG. This is why builders return data rather than JSX.

### 8. Removed

- `MahallaScene.tsx`, `House.tsx`, `Milestone.tsx`, `ROW_CAPACITY` / `ROWS` / `anonymousCrowd` and the "+N" chips, once nothing imports them.
- `shared/mahalla.ts` keeps the milestone rules. Any row-capacity export that becomes unused goes.

### 9. Tests

- `tests/town.test.ts`:
  - The same input gives the same layout.
  - No two plots, roads, lots or the hovli overlap.
  - Each tier gets at least `crowd[t]` plots.
  - The bands are ordered by distance (every nextdoor plot is closer than every street plot, and so on).
  - Lots stay in bounds.
  - Growing one tier's count never changes the plots of earlier slots in the same tier.
- A server test for `slot`: arrival order within a tier, and the response after an attempt.
- The existing 28 tests keep passing. Typecheck is clean, the build has no warnings, and the impeccable detector stays clean.

## Left to the builder

- The exact band, ring-road and lot spacing, and the tie-break order within a ring, as long as the tests above hold.
- The LOD threshold, the culling margin and the throttle.
- The exact animation timings and easing.
- The house variety details, as long as they stay in the palette and the no-emoji, no-raster rules.
- Whether the Dashboard's +/− buttons are worth keeping after a phone test. Pinch is the main gesture.

## Open for the user

- Proofread the new Uzbek strings: "Mening hovlim", "Suring va kattalashtiring", "N qo'shni qoldi", "Qo'shni".
- Test on the phone that the map pans smoothly with 300 neighbours, and that the sheet and the map don't fight.
