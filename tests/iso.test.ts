import { describe, expect, it } from "vitest";
import type { TierId } from "../shared/score";
import { buildTown, type SceneInput } from "../web/src/scene/iso/buildTown";
import type { Item, Shape } from "../web/src/scene/iso/shapes";

const zero: Record<TierId, number> = { nextdoor: 0, street: 0, mahalla: 0, far: 0 };
const input: SceneInput = { code: "abc", crowd: { nextdoor: 3, street: 4, mahalla: 3, far: 2 }, skin: "klassik", mode: "live" };

const houses = (items: Item[]) => items.filter((i) => i.hit?.kind === "house");
const allShapes = (items: Item[], ground: Shape[]) => [...ground, ...items.flatMap((i) => [...i.shapes, ...i.lod])];

describe("buildTown", () => {
  it("is deterministic", () => {
    expect(buildTown(input)).toEqual(buildTown(input));
  });

  it("sorts items by depth", () => {
    const d = buildTown(input).items.map((i) => i.depth);
    expect(d).toEqual([...d].sort((a, b) => a - b));
  });

  it("draws one house per neighbour and one hovli", () => {
    const { items } = buildTown(input);
    expect(houses(items)).toHaveLength(12);
    expect(items.filter((i) => i.hit?.kind === "owner")).toHaveLength(1);
  });

  it("has no NaN anywhere for an empty mahalla", () => {
    const s = JSON.stringify(buildTown({ ...input, crowd: zero }));
    expect(s).not.toMatch(/NaN|null/);
  });

  it("clamps a stale friend slot onto the last house of the tier", () => {
    const { items } = buildTown({ ...input, crowd: { ...zero, street: 2 }, me: { tier: "street", slot: 5 } });
    const street = houses(items).filter((i) => i.hit?.kind === "house" && i.hit.tier === "street");
    expect(street).toHaveLength(2);
    const mine = street.filter((i) => i.hit?.kind === "house" && i.hit.me);
    expect(mine).toHaveLength(1);
    expect(mine[0].hit).toMatchObject({ slot: 1 });
  });

  it("still draws the friend when their tier count is stale at zero", () => {
    const { items } = buildTown({ ...input, crowd: zero, me: { tier: "far", slot: 0 } });
    expect(houses(items).filter((i) => i.hit?.kind === "house" && i.hit.me)).toHaveLength(1);
  });

  it("card mode has no animation, no text and no walkers", () => {
    const s = buildTown({ ...input, mode: "card" });
    const shapes = allShapes(s.items, s.ground);
    expect(shapes.some((x) => x.k === "text")).toBe(false);
    expect(shapes.some((x) => x.k === "circle" && x.cls)).toBe(false);
    expect(s.walkerPath).toBe("");
  });

  it("gives every house a lighter level-of-detail version", () => {
    for (const i of houses(buildTown(input).items)) expect(i.lod.length).toBeLessThan(i.shapes.length);
  });

  it("shows locked milestone lots with how many neighbours are left", () => {
    const { items } = buildTown(input); // 12 neighbours: choyxona and novvoyxona open
    const texts = items.flatMap((i) => i.shapes).filter((x): x is Extract<Shape, { k: "text" }> => x.k === "text").map((x) => x.text);
    expect(texts).toContain("Choyxona");
    expect(texts).toContain("Novvoyxona");
    expect(texts).toContain("3 qo'shni qoldi");
    expect(texts).toContain("18 qo'shni qoldi");
  });

  it("puts every item inside the scene bounds", () => {
    const { items, bounds } = buildTown({ ...input, crowd: { nextdoor: 40, street: 80, mahalla: 120, far: 60 } });
    for (const i of items) {
      expect(i.box[0]).toBeGreaterThanOrEqual(bounds[0]);
      expect(i.box[1]).toBeGreaterThanOrEqual(bounds[1]);
      expect(i.box[2]).toBeLessThanOrEqual(bounds[2]);
      expect(i.box[3]).toBeLessThanOrEqual(bounds[3]);
    }
  });
});

describe("skins from above", () => {
  const SKIN_IDS = ["klassik", "samarqand", "buxoro", "xiva", "atlas"];

  it("gives every skin its own frame around the town", () => {
    const frames = SKIN_IDS.map((skin) => JSON.stringify(buildTown({ ...input, skin }).items.filter((i) => i.tag === "frame")));
    for (const f of frames) expect(f).not.toBe("[]");
    expect(new Set(frames).size).toBe(SKIN_IDS.length);
  });

  it("gives every skin its own ground", () => {
    const grounds = SKIN_IDS.map((skin) => JSON.stringify(buildTown({ ...input, skin }).ground));
    expect(new Set(grounds).size).toBe(SKIN_IDS.length);
  });

  it("wraps the xiva wall around the whole town as it grows", () => {
    for (const crowd of [input.crowd, { nextdoor: 30, street: 60, mahalla: 90, far: 40 }]) {
      const s = buildTown({ ...input, skin: "xiva", crowd });
      const frame = s.items.filter((i) => i.tag === "frame");
      const x0 = Math.min(...frame.map((i) => i.box[0])), x1 = Math.max(...frame.map((i) => i.box[2]));
      const y0 = Math.min(...frame.map((i) => i.box[1])), y1 = Math.max(...frame.map((i) => i.box[3]));
      const n = s.town.size;
      // the town's own diamond: left, top, right and bottom corners
      expect(x0).toBeLessThanOrEqual(-n * 20 + 20);
      expect(x1).toBeGreaterThanOrEqual(n * 20 - 20);
      expect(y0).toBeLessThanOrEqual(10);
      expect(y1).toBeGreaterThanOrEqual(n * 20 - 20);
    }
  });
});

describe("story card scene", () => {
  it("is safe to paint as an <img>: no photos, animation, text, external refs or NaN", async () => {
    const { createElement } = await import("react");
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { TownSvg } = await import("../web/src/scene/TownSvg");
    const { cardView } = await import("../web/src/lib/shareCard");
    for (const me of [undefined, { tier: "far" as const, slot: 1 }]) {
      const scene = buildTown({ ...input, mode: "card", owner: "Aziza", me });
      const view = cardView(scene, me ? "friend" : "owner");
      const svg = renderToStaticMarkup(createElement(TownSvg, { scene, view, skin: "samarqand", width: 1080, height: 1920 }));
      expect(svg).not.toMatch(/<image|town-smoke|town-twinkle|<text|url\(http|NaN|animateMotion/);
      expect(svg.startsWith("<svg")).toBe(true);
    }
  });

  it("frames the friend's house and the hovli together", async () => {
    const { cardView } = await import("../web/src/lib/shareCard");
    const scene = buildTown({ ...input, mode: "card", owner: "Aziza", me: { tier: "far", slot: 1 } });
    const view = cardView(scene, "friend");
    const mine = scene.items.find((i) => i.hit?.kind === "house" && i.hit.me)!;
    for (const [x, y] of [mine.anchor!, scene.home]) {
      expect(x).toBeGreaterThan(view.x);
      expect(x).toBeLessThan(view.x + view.w);
      expect(y).toBeGreaterThan(view.y);
      expect(y).toBeLessThan(view.y + view.h);
    }
  });
});
