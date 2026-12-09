import { describe, expect, it } from "vitest";
import type { TierId } from "../shared/score";
import { RESERVE, houseSeed, layoutTown, slotsOf, type Tile, type Town } from "../shared/town";

const TIER_IDS: TierId[] = ["nextdoor", "street", "mahalla", "far"];
const zero: Record<TierId, number> = { nextdoor: 0, street: 0, mahalla: 0, far: 0 };
const crowd: Record<TierId, number> = { nextdoor: 3, street: 4, mahalla: 3, far: 2 };

const key = (t: Tile) => `${t.x},${t.y}`;
const cheb = (town: Town, t: Tile) => Math.max(Math.abs(t.x - town.centre), Math.abs(t.y - town.centre));

function lotTiles(town: Town): Tile[] {
  return Object.values(town.lots).flatMap((l) => [l, { x: l.x + 1, y: l.y }, { x: l.x, y: l.y + 1 }, { x: l.x + 1, y: l.y + 1 }]);
}

function hovliTiles(town: Town): Tile[] {
  const out: Tile[] = [];
  for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) out.push({ x: town.centre + dx, y: town.centre + dy });
  return out;
}

describe("layoutTown", () => {
  it("is deterministic", () => {
    expect(layoutTown("abc", crowd)).toEqual(layoutTown("abc", crowd));
  });

  it("never overlaps the hovli, roads, plots and lots", () => {
    const town = layoutTown("abc", crowd);
    const all = [...hovliTiles(town), ...town.roads, ...TIER_IDS.flatMap((t) => town.plots[t]), ...lotTiles(town)].map(key);
    expect(new Set(all).size).toBe(all.length);
  });

  it("gives every tier enough plots", () => {
    const town = layoutTown("abc", crowd);
    for (const t of TIER_IDS) expect(town.plots[t].length).toBeGreaterThanOrEqual(crowd[t] + RESERVE[t]);
  });

  it("orders the bands by distance from the hovli", () => {
    const town = layoutTown("abc", { nextdoor: 20, street: 70, mahalla: 5, far: 90 });
    for (let i = 0; i < TIER_IDS.length - 1; i++) {
      const inner = Math.max(...town.plots[TIER_IDS[i]].map((p) => cheb(town, p)));
      const outer = Math.min(...town.plots[TIER_IDS[i + 1]].map((p) => cheb(town, p)));
      expect(inner).toBeLessThan(outer);
    }
  });

  it("keeps earlier slots in place when the same tier grows", () => {
    // Offsets from the hovli: the town itself grows, so absolute tiles shift with its centre.
    const rel = (town: Town, tiles: Tile[]) => tiles.map((t) => ({ x: t.x - town.centre, y: t.y - town.centre }));
    const a = layoutTown("abc", { ...zero, street: 5 });
    const b = layoutTown("abc", { ...zero, street: 60 });
    expect(rel(b, b.plots.street.slice(0, 5))).toEqual(rel(a, a.plots.street.slice(0, 5)));
  });

  it("handles an empty mahalla", () => {
    const town = layoutTown("abc", zero);
    expect(town.empty).toHaveLength(RESERVE.nextdoor + RESERVE.street);
    expect(town.size).toBeGreaterThan(0);
    expect(town.centre).toBe(town.size >> 1);
  });

  it("handles 1000 neighbours with every tile in bounds", () => {
    const big = { nextdoor: 250, street: 250, mahalla: 250, far: 250 };
    const town = layoutTown("abc", big);
    for (const t of TIER_IDS) expect(town.plots[t].length).toBeGreaterThanOrEqual(big[t]);
    const tiles = [...town.roads, ...TIER_IDS.flatMap((t) => town.plots[t]), ...lotTiles(town), ...town.trees, ...town.lamps];
    for (const p of tiles) {
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.y).toBeGreaterThanOrEqual(0);
      expect(p.x).toBeLessThan(town.size);
      expect(p.y).toBeLessThan(town.size);
    }
  });

  it("keeps the milestone lots inside the street band", () => {
    const town = layoutTown("abc", crowd);
    const s = town.bands.street.start;
    for (const p of lotTiles(town)) {
      expect(cheb(town, p)).toBeGreaterThanOrEqual(s);
      expect(cheb(town, p)).toBeLessThanOrEqual(s + 1);
    }
  });

  it("puts empty plots right after the taken ones", () => {
    const town = layoutTown("abc", crowd);
    expect(town.empty).toEqual([
      ...town.plots.nextdoor.slice(crowd.nextdoor, crowd.nextdoor + RESERVE.nextdoor),
      ...town.plots.street.slice(crowd.street, crowd.street + RESERVE.street),
    ]);
  });

  it("differs between mahallas", () => {
    expect(layoutTown("abc", crowd).plots.street).not.toEqual(layoutTown("xyz", crowd).plots.street);
  });
});

describe("slotsOf", () => {
  it("orders by id within each tier", () => {
    const slots = slotsOf([
      { id: 9, tier: "street" },
      { id: 3, tier: "street" },
      { id: 5, tier: "far" },
    ]);
    expect(slots).toEqual(
      new Map([
        [3, 0],
        [9, 1],
        [5, 0],
      ]),
    );
  });
});

describe("houseSeed", () => {
  it("is stable and depends on tier and slot", () => {
    expect(houseSeed("abc", "street", 2)).toBe(houseSeed("abc", "street", 2));
    expect(houseSeed("abc", "street", 2)).not.toBe(houseSeed("abc", "street", 3));
    expect(houseSeed("abc", "far", 2)).not.toBe(houseSeed("abc", "street", 2));
  });
});
