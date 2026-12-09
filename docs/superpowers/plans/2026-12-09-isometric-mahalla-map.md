# Isometric Mahalla Map Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the flat front-on mahalla scene with an explorable isometric town (pan, pinch, tap) on Create, Play, Dashboard and the story card.

**Architecture:** There are three layers.
- **Layout:** `shared/town.ts` is a pure function that turns `(code, crowd)` into a tile map. It is shared with the server for slots.
- **Geometry:** `web/src/scene/iso/` is pure and turns the tile map plus skin into a draw list: plain data shapes with depth, box and hit id.
- **Rendering:** `TownSvg` renders a draw list as static SVG (used by the live map and the card). `TownMap` adds the camera, gestures, culling, taps and animation.

All drawing stays hand-built SVG.

**Tech Stack:** React 19 + TS, Vite, Hono on Cloudflare Pages Functions, D1, vitest. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-09-isometric-mahalla-map-design.md`. Visual reference: mockup B in `.superpowers/brainstorm/132502-1796827942/content/iso-options.html` (its `buildScene` is a working prototype of the builders and the camera; port, don't copy blindly).

## Global Constraints

- No new runtime or dev dependency. No 3D library, no raster or generated images, and no emoji as artwork.
- No tree as the hero, no Santa, no fortune-telling motif (the anti-Archa and halal rules in `CLAUDE.md`).
- A friend never receives another neighbour's name, photo or score. The server keeps sending only `crowd` counts plus the friend's own `slot`.
- UI text is Uzbek (Latin), addressed with "siz". New strings, for the user to proofread: `Mening hovlim`, `Suring va kattalashtiring`, `{n} qo'shni qoldi`, `Qo'shni`.
- Migrations are append-only. This work adds **no** migration.
- Card-mode SVG has no external references, no `<image>`, no CSS animation classes and no text that relies on web fonts.
- **Commits:** the user commits only on request. Each task ends at a green checkpoint (`npm run typecheck && npm test`) instead of a commit. Commit only if the user asks.
- Done means: typecheck clean, all tests pass, `npm run build` with no warnings, and the impeccable detector clean.

## Review Focus

1. **Zero neighbours** (Create, a brand-new owner): the town renders with the hovli, empty dashed plots and locked lots. There is no NaN in any coordinate, and the `home` camera works. Test in Task 1 and Task 3.
2. **A huge mahalla (1000 neighbours):** the layout finishes fast, the size grows sanely, and every tier has enough plots. Test in Task 1. Phone performance with 300 is checked in Task 8.
3. **A stale friend slot:** another friend moves in between the GET and the render, or an admin re-score changes the tier, so `slot >= crowd[tier]`. The friend's house is still drawn, and drawn once. Test in Task 3 (`buildTown` clamps it).
4. **Gesture collisions:** a pinch starting on the sheet, a slow drag under 8px read as a tap, wheel zoom on desktop Telegram, and a Telegram swipe-down while panning. Manual check in Task 6 on the phone.
5. **The story card in the Telegram iOS WebView:** the card-mode SVG must load as an `<img>` data URL. Test in Task 3 (card mode emits no `cls`, no `text` shapes, no photo).

---

### Task 1: Town layout (`shared/town.ts`)

**Files:**
- Create: `shared/town.ts`
- Create: `tests/town.test.ts`
- Modify: `web/src/scene/palettes.ts:112-116`. Delete `hashString` and import it from `shared/town.ts` where it is used.

**Interfaces:**
- Produces:
  ```ts
  export interface Tile { x: number; y: number }
  export interface Band { start: number; rings: number }       // chebyshev rings from centre
  export interface Town {
    size: number; centre: number;                               // size x size tiles, hovli at |dx|,|dy| <= 1
    roads: Tile[];                                              // ring roads + the lane cross
    plots: Record<TierId, Tile[]>;                              // slot order; plots[t].length >= crowd[t] + RESERVE[t]
    empty: Tile[];                                              // dashed free plots
    lots: Record<MilestoneId, Tile>;                            // min-x/min-y corner of each 2x2 lot
    bands: Record<TierId, Band>;
    trees: Tile[]; lamps: Tile[];
  }
  export const RESERVE: Record<TierId, number>;                 // { nextdoor: 3, street: 2, mahalla: 0, far: 0 }
  export function layoutTown(code: string, crowd: Record<TierId, number>): Town;
  export function slotsOf(rows: { id: number; tier: TierId }[]): Map<number, number>; // id -> index within tier by ascending id
  export function houseSeed(code: string, tier: TierId, slot: number): number;        // hashString(`${code}:${tier}:${slot}`)
  export function hashString(str: string): number;              // moved verbatim from palettes.ts
  ```

**Layout algorithm (the tests don't fully determine it):**
- Ring `d` is the set of tiles with `max(|x-c|, |y-c|) === d`.
- Lane tiles (`x === c` or `y === c`, with `d >= 2`) are roads.
- Bands go outward in `TIERS` order, starting at ring 2. Each band is followed by one ring-road ring.
- `street` has at least 2 rings, because the four 2×2 lots sit on its diagonal corners:
  - choyxona `(c-s-1, c+s)`, left on screen
  - novvoyxona `(c+s, c-s-1)`, right
  - bozor `(c-s-1, c-s-1)`, back
  - maydon `(c+s, c+s)`, front
  - Here `s = bands.street.start`. Lot tiles are not plots.
- Every other band has at least 1 ring. A band grows a ring at a time until its plots are at least `crowd[t] + RESERVE[t]`.
- Plot order inside a band:
  - inner ring first;
  - within a ring, by ascending Euclidean distance to the centre (side middles before corners);
  - then by `hashString(`${code}:${x}:${y}`)`.
- `size = 2 * (last ring + 1) + 1`, with `centre = size >> 1`, so there is a one-tile snow margin.
- `empty` takes `plots[t].slice(crowd[t], crowd[t] + RESERVE[t])` for nextdoor and street.
- `trees`: unoccupied, non-empty plots and margin tiles where `hashString(`t:${code}:${x}:${y}`) % 100 < 30`.
- `lamps`: road tiles where `(x + y) % 3 === 0`.

- [ ] **Step 1: Write the failing tests** in `tests/town.test.ts`:

```ts
const zero = { nextdoor: 0, street: 0, mahalla: 0, far: 0 };
it("is deterministic", () => expect(layoutTown("abc", crowd)).toEqual(layoutTown("abc", crowd)));
it("never overlaps hovli, roads, plots and lots", () => { /* collect every tile key incl. 4 tiles per lot and 9 hovli tiles; expect unique */ });
it("gives every tier enough plots", () => for (const t of TIER_IDS) expect(town.plots[t].length).toBeGreaterThanOrEqual(crowd[t] + RESERVE[t]));
it("orders bands by distance", () => { /* max chebyshev of nextdoor < min of street < ... < min of far */ });
it("keeps earlier slots in place when the same tier grows", () => {
  const a = layoutTown("abc", { ...zero, street: 5 }), b = layoutTown("abc", { ...zero, street: 60 });
  expect(b.plots.street.slice(0, 5)).toEqual(a.plots.street.slice(0, 5));
});
it("handles an empty mahalla", () => { const t = layoutTown("abc", zero); expect(t.empty).toHaveLength(5); expect(t.size).toBeGreaterThan(0); });
it("handles 1000 neighbours", () => { const t = layoutTown("abc", { nextdoor: 250, street: 250, mahalla: 250, far: 250 }); /* plots ok, all tiles within 0..size-1 */ });
it("keeps lots inside the street band and in bounds", () => { /* each lot tile chebyshev in [s, s+1] */ });
it("slotsOf orders by id within each tier", () => expect(slotsOf([{id:9,tier:"street"},{id:3,tier:"street"},{id:5,tier:"far"}])).toEqual(new Map([[3,0],[9,1],[5,0]])));
```

- [ ] **Step 2: Run `npx vitest run tests/town.test.ts`.** Expected: FAIL, because `shared/town.ts` does not exist.
- [ ] **Step 3: Implement `shared/town.ts`** to the interface and algorithm above. Move `hashString` and fix its imports.
- [ ] **Step 4: Run `npx vitest run tests/town.test.ts`.** Expected: PASS.
- [ ] **Step 5: Checkpoint.** Run `npm run typecheck && npm test`. Expected: clean, all green.

---

### Task 2: Server slots + local seed

**Files:**
- Modify: `server/db.ts`. Add `slotOf`.
- Modify: `server/app.ts`:
  - the `GET /mahalla/:code` select of `mine` (about line 237)
  - the `POST /mahalla/:code/attempt` return (about line 305)
  - the `/me/mahalla` `friends` map (about line 352)
- Modify: `web/src/lib/api.ts`: `AttemptResult`, `MahallaView`, `Friend`.
- Modify: `scripts/seed-local.mjs`. Add `{ owner: 1300, name: "Lola", size: 300 }`.

**Interfaces:**
- Consumes: `slotsOf` from Task 1.
- Produces:
  - `slotOf(db: D1Database, code: string, tier: TierId, attemptId: number): Promise<number>`. It runs `SELECT COUNT(*) AS n FROM attempts WHERE mahalla_code = ? AND tier = ? AND id < ?`.
  - The `AttemptResult` and `MahallaView.result` gain `slot: number`.
  - `Friend` gains `slot: number`, set by the server with `slotsOf(results)`.

- [ ] **Step 1: Make the friend GET read `id, guesses` and return `result.slot`.** The attempt route uses `ins.meta.last_row_id` for the new id and returns `slot`.
- [ ] **Step 2: Have `/me/mahalla` add `slot` to each friend** from `slotsOf(results.map(a => ({ id: a.id, tier: a.tier })))`.
- [ ] **Step 3: Update the `api.ts` types and add the 300-neighbour owner to the seed.**
- [ ] **Step 4: Verify locally.**
  - Run `npm run db:migrate:local && npm run dev`, then `node scripts/seed-local.mjs`.
  - `curl -H 'x-dev-user: {"id":1012,"first_name":"Nodira"}' localhost:8788/api/me/mahalla | jq '.friends[] | [.tier,.slot]'`
  - Expected: within each tier the slots are 0..n-1 with no gaps.
- [ ] **Step 5: Checkpoint.** Run `npm run typecheck && npm test`.

---

### Task 3: Isometric geometry and draw list (`web/src/scene/iso/`)

**Files:**
- Create: `web/src/scene/iso/project.ts`: `P(x, y, z)` projection and `TW`.
- Create: `web/src/scene/iso/shapes.ts`: the draw-list types.
- Create: `web/src/scene/iso/builders.ts`: `house`, `hovli`, `milestone`, `ground`, `road`, `lamp`, `tree`, `emptyPlot`, `slab`.
- Create: `web/src/scene/iso/buildTown.ts`.
- Create: `tests/iso.test.ts`.

**Interfaces:**
- Consumes: `Town`, `layoutTown` and `houseSeed` from Task 1; `Palette` and `paletteFor` from `palettes.ts`; `milestoneState` from `shared/mahalla.ts`.
- Produces:
  ```ts
  export type Shape =
    | { k: "poly"; pts: number[]; fill: string; stroke?: string; dash?: string; opacity?: number }
    | { k: "circle"; cx: number; cy: number; r: number; fill: string; opacity?: number; cls?: "smoke" | "twinkle"; delay?: number }
    | { k: "path"; d: string; fill: string; stroke?: string; opacity?: number }
    | { k: "text"; x: number; y: number; text: string; size: number; fill: string; font: "display" | "body" };
  export interface Item {
    depth: number;                        // centre x+y in tile units
    box: [number, number, number, number]; // screen-space x0,y0,x1,y1 for culling
    shapes: Shape[]; lod: Shape[];        // lod = plain block version, no windows/smoke
    hit?: { kind: "owner" } | { kind: "house"; tier: TierId; slot: number } | { kind: "lot"; id: MilestoneId };
    anchor?: [number, number];            // screen point above the roof, for bubbles and camera focus
  }
  export interface Scene { ground: Shape[]; items: Item[]; walkerPath: string; bounds: [number, number, number, number]; home: [number, number] }
  export interface SceneInput {
    code: string; crowd: Record<TierId, number>; skin: string; mode: "live" | "still" | "card";
    me?: { tier: TierId; slot: number };   // clamp: if slot >= crowd[tier] use crowd[tier]-1 (and >= 0)
  }
  export function buildTown(input: SceneInput): Scene;        // items sorted by depth
  ```
- House looks come from `houseSeed(code, tier, slot)`. Flat (45%), gable (35%) or ayvon (20%) roof; snow; lit windows; chimney smoke on about 60% of flat roofs. `far` is lower.
- Locked lots: a dashed footprint, a ghost outline and a chip `{left} qo'shni qoldi`. The chip is a `text` shape in live and still modes only.
- In `mode === "card"`: no `cls`, no `text`, and walkers are omitted (`walkerPath: ""`).

- [ ] **Step 1: Write the failing tests** in `tests/iso.test.ts`:

```ts
it("is deterministic", () => expect(buildTown(input)).toEqual(buildTown(input)));
it("sorts items by depth", () => { const d = buildTown(input).items.map(i => i.depth); expect(d).toEqual([...d].sort((a, b) => a - b)); });
it("draws one house per neighbour plus the hovli", () => { /* count hit.kind==="house" === sum(crowd); exactly one owner */ });
it("has no NaN anywhere for an empty mahalla", () => expect(JSON.stringify(buildTown({ ...input, crowd: zero }))).not.toMatch(/NaN|null/));
it("clamps a stale friend slot", () => { const s = buildTown({ ...input, crowd: { ...zero, street: 2 }, me: { tier: "street", slot: 5 } }); /* exactly 2 street houses, one has slot 1 */ });
it("card mode has no animation, text or walkers", () => { const s = buildTown({ ...input, mode: "card" }); /* no shape with cls or k==="text"; walkerPath === "" */ });
it("lod is lighter than full", () => { for (const i of buildTown(input).items.filter(i => i.hit?.kind === "house")) expect(i.lod.length).toBeLessThan(i.shapes.length); });
it("shows locked lots until reached", () => { /* crowd total 12: choyxona+novvoyxona open, bozor chip text "3 qo'shni qoldi" */ });
```

- [ ] **Step 2: Run `npx vitest run tests/iso.test.ts`.** Expected: FAIL (modules missing).
- [ ] **Step 3: Implement `project.ts`, `shapes.ts`, `builders.ts`, `buildTown.ts`.** Port the mockup's `box`, `winL`, `winR`, `house`, `owner`, `milestone`, `tree`, `lamp`, `emptyPlot` into shape-returning functions.
- [ ] **Step 4: Run `npx vitest run tests/iso.test.ts`.** Expected: PASS.
- [ ] **Step 5: Checkpoint.** Run `npm run typecheck && npm test`.

---

### Task 4: Skins from above

**Files:**
- Modify: `web/src/scene/palettes.ts`. Replace `backdrop: Backdrop` with `frame: Frame` and add `groundMotif: Motif`.
- Modify: `web/src/scene/iso/builders.ts`. Add `frame(town, pal)` and apply the motifs in `ground` and `road`.
- Modify: `tests/iso.test.ts`.

**Interfaces:**
- Produces:
  - `type Frame = "poplars" | "domes" | "fort" | "citywall" | "rugs"`
  - `type Motif = "none" | "tilekerb" | "brick" | "sand" | "ikat"`
  - `frame(town: Town, pal: Palette): Item[]`
- Mapping (from the spec, section 6):
  - klassik: poplars / none
  - samarqand: domes / tilekerb
  - buxoro: fort / brick
  - xiva: citywall / sand
  - atlas: rugs / ikat
- The Xiva wall goes around the whole town and follows `town.size`. The other frames sit beyond the back edges.
- The wall `band` keeps its role: a stripe on front walls and on the hovli gate.

- [ ] **Step 1: Write the failing test.** Building with each of the 5 skins gives 5 pairwise-different `JSON.stringify(scene.items.filter(i => !i.hit))` outputs. Also, the xiva frame's bounds contain every plot.
- [ ] **Step 2: Run it.** Expected: FAIL.
- [ ] **Step 3: Implement it.**
- [ ] **Step 4: Run `npx vitest run tests/iso.test.ts`.** Expected: PASS.
- [ ] **Step 5: Checkpoint.**

---

### Task 5: Camera math + `TownSvg` + `TownMap`

**Files:**
- Create: `web/src/scene/iso/camera.ts`
- Create: `web/src/scene/TownSvg.tsx`
- Create: `web/src/scene/TownMap.tsx`
- Modify: `web/src/styles.css`: map, bubble, controls, snow, `.smoke` and `.twinkle` keyframes, and `prefers-reduced-motion`.
- Create: `tests/camera.test.ts`

**Interfaces:**
- Consumes: `Scene`, `Item`, `Shape` and `buildTown` from Task 3.
- Produces:
  ```ts
  // camera.ts — View is an SVG viewBox in scene units; vw/vh are the element's px size
  export interface View { x: number; y: number; w: number; h: number }
  export interface Limits { bounds: [number, number, number, number]; minW: number; maxW: number }
  export function fitView(bounds: Limits["bounds"], vw: number, vh: number, insets: { top: number; bottom: number }): View;
  export function zoomAt(v: View, factor: number, px: number, py: number, vw: number, vh: number, lim: Limits): View;
  export function panBy(v: View, dxPx: number, dyPx: number, vw: number, vh: number, lim: Limits): View;
  export function clampView(v: View, lim: Limits): View;       // keeps >= 35% of the view over the town
  export function focusOn(pt: [number, number], w: number, vw: number, vh: number, lim: Limits): View;
  // TownSvg.tsx — pure, hook-free, safe for renderToStaticMarkup
  export function TownSvg(props: { scene: Scene; view: View; skin: string; lod?: boolean; visible?: (i: Item) => boolean; highlight?: Item["hit"] }): JSX.Element;
  // TownMap.tsx
  export interface NamedHouse { tier: TierId; slot: number; name: string; photo: string | null; score10: number }
  export function TownMap(props: {
    code: string; owner: { name: string }; crowd: Record<TierId, number>; skin: string;
    mode: "live" | "still"; named?: NamedHouse[]; me?: NamedHouse; arriving?: boolean;
    insets?: { top: number; bottom: number }; controls?: boolean;
  }): JSX.Element;
  ```
- Limits:
  - `maxW` is the `fitView` width, so you can zoom out at most to the whole town.
  - `minW` is the home width / 4.
  - Home is `focusOn(scene.home, homeW)`, where `homeW` fits the hovli plus the nextdoor and street bands.
- Live behaviour, per spec section 4:
  - **Gestures:**
    - One pointer pans and two pointers pinch; the wheel zooms.
    - A tap moves under 8px; a double-tap within 300ms zooms 2.2× at the point.
    - During a gesture, write the CSS `transform` on the map `<g>` through a ref. Commit the `View` to state on pointerup.
  - **Rendering:**
    - Culling: re-filter `items` by `box` against the view plus a 25% margin on commit, throttled to 120ms during a gesture.
    - LOD below a 1.3 zoom factor relative to `maxW`.
  - **Bubble, by viewer:**
    - Owner: `named` gives the name and `TIER` label.
    - Friend on their own house: `me.name` and `{score10}/10`.
    - Other houses: `Qo'shni`.
    - The hovli: the owner's name.
  - **Controls:**
    - With `controls`: a `Mening hovlim` button bottom-left and +/− bottom-right, both above `insets.bottom`.
    - The first-visit hint `Suring va kattalashtiring` fades on the first gesture.
  - **Arriving:** the camera glides from home to the friend's plot `anchor` over 1200ms, then the house drops in (CSS translate + bounce, a dust puff). With reduced motion it jumps.
  - **Still mode:** no listeners, home view.

- [ ] **Step 1: Write the failing tests** in `tests/camera.test.ts`:

```ts
it("fitView contains the bounds inside the insets", ...);
it("zoomAt keeps the world point under the cursor", () => { /* world(px,py) before === after */ });
it("respects minW and maxW", () => { expect(zoomAt(v, 1e6, 0, 0, vw, vh, lim).w).toBe(lim.minW); expect(zoomAt(v, 1e-6, 0, 0, vw, vh, lim).w).toBe(lim.maxW); });
it("clampView never loses the town", () => { const c = panBy(v, 1e6, 1e6, vw, vh, lim); /* overlap with bounds >= 35% of view */ });
it("keeps the aspect ratio", () => expect(zoomAt(v, 2, 10, 10, vw, vh, lim).h / zoomAt(v, 2, 10, 10, vw, vh, lim).w).toBeCloseTo(vh / vw));
```

- [ ] **Step 2: Run `npx vitest run tests/camera.test.ts`.** Expected: FAIL.
- [ ] **Step 3: Implement `camera.ts`.** Run the tests. Expected: PASS.
- [ ] **Step 4: Implement `TownSvg.tsx` and `TownMap.tsx` plus the CSS.** Mount on a scratch route (`?dev=1012`, Dashboard) to see it.
- [ ] **Step 5: Checkpoint.** Run `npm run typecheck && npm test && npm run build`. Expected: no warnings.

---

### Task 6: Wire the pages

**Files:**
- Modify: `web/src/pages/Create.tsx:84,157`. `SceneBlock` becomes `<TownMap mode="still" crowd={zero} code="new" … />`.
- Modify: `web/src/pages/Play.tsx:115-118, 228-236`. Intro: `mode="live"` with `crowd`. Reveal: `me={{ tier, slot: result.slot, name: me.first_name, score10, photo: null }}` with `arriving={fresh}`.
- Modify: `web/src/pages/Dashboard.tsx:110,150,269-290`. `DashScene` renders `<TownMap mode="live" controls insets={{ top: 0, bottom: bottomH }} named={friends} … />`, where `crowd` is derived by counting `friends` per tier. The skin preview passes `shownSkin`.
- Modify: `web/src/pages/Dashboard.tsx:358`. `SkinSwatch` becomes a small `TownSvg` tile: 3×3 tiles, one house, plus that skin's frame piece.

**Interfaces:**
- Consumes: `TownMap`, `NamedHouse` (Task 5); `slot` on `Friend`, `AttemptResult` and `MahallaView.result` (Task 2).

- [ ] **Step 1: Wire Create, Play and Dashboard as listed.**
- [ ] **Step 2: Run the browser check** (`npm run dev` plus the seed).
  - Owners 1000/1003/1012/1040/1300 each render.
  - The skin preview swaps live.
  - The friend flow: play as a new dev user on code `size 12`, and the camera glides to the new house.
- [ ] **Step 3: Phone check, Review Focus line 4** (user on a real phone):
  - A drag that starts on the sheet moves only the sheet.
  - Panning never closes the Mini App.
  - Pinch works.
  - A tap under 8px opens the bubble.
- [ ] **Step 4: Checkpoint.** Run `npm run typecheck && npm test && npm run build`.

---

### Task 7: Story card on the new scene

**Files:**
- Modify: `web/src/lib/shareCard.ts:7,10-16,26-29,55-70,80-84,116-119`.
- Modify: the callers in `Dashboard.tsx` (about line 240) and `Play.tsx` (about line 251).

**Interfaces:**
- Consumes: `buildTown`, `TownSvg` and `focusOn`.
- Produces: `CardScene` becomes `{ code: string; owner: string; crowd: Record<TierId, number>; skin: string; me?: { tier: TierId; slot: number } }`.
  - With `me`, the frame centres between the hovli and the friend's house, and the friend's house is highlighted.
  - Without `me`, it frames the hovli plus the nextdoor and street bands.
- Render `renderToStaticMarkup(<TownSvg scene={buildTown({ ..., mode: "card" })} view={...} skin={skin} />)` at 1080×1080 and draw it at `SCENE_TOP = 520`.
- The owner's name is drawn by canvas text under the hovli's projected anchor, as today.

- [ ] **Step 1: Write the failing test** in `tests/iso.test.ts`: `renderToStaticMarkup(TownSvg(card scene))` matches neither `/<image|class="(smoke|twinkle)"|<text|url\(http/` nor `NaN`.
- [ ] **Step 2: Run it.** Expected: FAIL until card mode and `TownSvg` meet it, then PASS.
- [ ] **Step 3: Rework `shareCard.ts` and the two callers.** Generate an owner card and a friend card in the dev server. Open both PNGs and check the framing and the name position.
- [ ] **Step 4: Checkpoint.**

---

### Task 8: Remove the old scene, performance pass, handoff

**Files:**
- Delete: `web/src/scene/MahallaScene.tsx`, `web/src/scene/House.tsx`, `web/src/scene/Milestone.tsx`.
- Modify: `shared/mahalla.ts:38-56`. Delete `ROW_CAPACITY`, `ROW_ORDER`, `Row` and `layout` if nothing imports them (`grep -rn "ROW_CAPACITY\|ROW_ORDER\|layout(" web server shared`).
- Modify: `tests/mahalla.test.ts:2,35-55`. Drop the `layout` tests that test deleted code.
- Modify: `.gitignore`. Add `.superpowers/`.
- Modify: `CLAUDE.md`. Update the visual direction, architecture (scene kit), scene capacity and status sections to the isometric map.

- [ ] **Step 1: Delete the old files and exports.** Run `npm run typecheck`. Expected: clean, with no dangling imports.
- [ ] **Step 2: Performance check on owner 1300 (300 neighbours).**
  - Chrome DevTools, Performance, with 4× CPU throttle: pan for 5s. Expected: no long frames over 50ms in a row.
  - Dashboard first paint: under 300ms after the `/me/mahalla` response.
  - **If it fails:** first tune culling, the LOD threshold and the smoke count. If it still fails, add `TownCanvas` (same `Scene`, `Path2D` per shape) behind `TownMap` for live mode only, and tell the user.
- [ ] **Step 3: Full verification.**
  - Run `npm run typecheck && npm test && npm run build`.
  - Run the impeccable detector on `web/src`.
  - Expected: all clean, the test count is above 28, and the build has no warnings.
- [ ] **Step 4: Update `CLAUDE.md` and `.gitignore`. Hand over to the user:**
  - the list of new Uzbek strings to proofread;
  - the phone test list (Review Focus 4 and 5, the 300-neighbour pan);
  - then the launch checks.
