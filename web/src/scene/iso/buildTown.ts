// Turns a mahalla (code + how many neighbours per tier) into a drawable scene.

import { MILESTONES, milestoneState } from "../../../../shared/mahalla";
import { TIERS, type TierId } from "../../../../shared/score";
import { houseSeed, layoutTown, type Town } from "../../../../shared/town";
import { paletteFor } from "../palettes";
import { emptyPlot, frame, ground, hovli, house, lamp, milestone, SLAB, tree, type Ctx, type Mode } from "./builders";
import { P } from "./project";
import type { Item, Shape } from "./shapes";

export interface SceneInput {
  code: string;
  crowd: Record<TierId, number>;
  skin: string;
  mode: Mode;
  owner?: string; // the pin shows its first letter
  me?: { tier: TierId; slot: number }; // the viewer's own house, if they live here
}

export interface Scene {
  town: Town;
  ground: Shape[];
  items: Item[]; // painter order
  walkerPath: string; // centre line of the first ring road; "" in card mode
  bounds: [number, number, number, number]; // screen x0, y0, x1, y1
  home: [number, number]; // above the hovli
}

const SKY_ROOM = 110; // room above the back corner for roofs, pins and chips

export function buildTown(input: SceneInput): Scene {
  const ctx: Ctx = { pal: paletteFor(input.skin), mode: input.mode };

  // A friend is always drawn, even if the counts they got are a moment stale.
  const crowd = { ...input.crowd };
  let me = input.me;
  if (me) {
    crowd[me.tier] = Math.max(crowd[me.tier] ?? 0, 1);
    me = { tier: me.tier, slot: Math.min(Math.max(0, me.slot), crowd[me.tier] - 1) };
  }

  const town = layoutTown(input.code, crowd);
  const c = town.centre;
  const items: Item[] = [hovli(ctx, c, (input.owner ?? "").trim().charAt(0).toUpperCase())];

  for (const { id: tier } of TIERS) {
    for (let slot = 0; slot < crowd[tier]; slot++) {
      const mine = me !== undefined && me.tier === tier && me.slot === slot;
      items.push(house(ctx, town.plots[tier][slot], houseSeed(input.code, tier, slot), tier, { kind: "house", tier, slot, ...(mine ? { me: true } : {}) }));
    }
  }
  for (const t of town.empty) items.push(emptyPlot(ctx, t));

  const total = TIERS.reduce((n, { id }) => n + (crowd[id] ?? 0), 0);
  const { reached } = milestoneState(total);
  for (const m of MILESTONES) items.push(milestone(ctx, town.lots[m.id], m.id, reached.includes(m.id), m.at - total));

  for (const t of town.trees) items.push(tree(ctx, t, t.x * 7919 + t.y * 104729));
  for (const t of town.lamps) items.push(lamp(ctx, t));
  items.push(...frame(ctx, town));
  items.sort((a, b) => a.depth - b.depth);

  let walkerPath = "";
  if (ctx.mode !== "card") {
    const d = town.bands.nextdoor.start + town.bands.nextdoor.rings;
    const lo = c - d + 0.5, hi = c + d + 0.5;
    walkerPath = "M" + [P(lo, lo), P(hi, lo), P(hi, hi), P(lo, hi)].map(([x, y]) => `${x},${y}`).join(" L") + " Z";
  }

  const n = town.size;
  return {
    town,
    ground: ground(ctx, town),
    items,
    walkerPath,
    bounds: [P(0, n)[0], P(0, 0)[1] - SKY_ROOM, P(n, 0)[0], P(n, n)[1] + SLAB],
    home: P(c + 0.5, c + 0.5, 20),
  };
}
