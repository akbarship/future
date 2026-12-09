// The mahalla as a town map, seen from above. Pure, so the server (slots) and the scene share it.
//
// The owner's hovli is the 3x3 block in the centre. Around it, each tier owns a band of rings
// (nextdoor closest, far outermost), with a ring road after every band and a cross of lanes
// running out from the hovli. A ring `d` is every tile whose larger offset from the centre is d.
// The town is a pure function of (code, crowd): the same counts give the same town on every phone.

import type { MilestoneId } from "./mahalla";
import { TIERS, type TierId } from "./score";

export interface Tile {
  x: number;
  y: number;
}

export interface Band {
  start: number; // first ring
  rings: number;
}

export interface Town {
  size: number; // the town is size x size tiles
  centre: number;
  roads: Tile[]; // ring roads and the lane cross
  plots: Record<TierId, Tile[]>; // slot order: slot i of tier t lives on plots[t][i]
  empty: Tile[]; // dashed free plots, an open invitation
  lots: Record<MilestoneId, Tile>; // the min-x, min-y corner of each 2x2 milestone lot
  bands: Record<TierId, Band>;
  trees: Tile[];
  lamps: Tile[];
}

/** Free plots kept visible after the taken ones, as dashed outlines. */
export const RESERVE: Record<TierId, number> = { nextdoor: 3, street: 2, mahalla: 0, far: 0 };

// The street band needs two rings: the milestone lots sit on its diagonal corners.
const MIN_RINGS: Record<TierId, number> = { nextdoor: 1, street: 2, mahalla: 1, far: 1 };
const FIRST_RING = 2; // rings 0 and 1 are the hovli
const TREE_PERCENT = 40;

export function hashString(str: string): number {
  let h = 7;
  for (const ch of str) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h;
}

/** Look seed of the house on a slot. The owner and friends see the same house; no ids leave the server. */
export function houseSeed(code: string, tier: TierId, slot: number): number {
  return hashString(`${code}:${tier}:${slot}`);
}

/** Each attempt's slot: its index within its tier by arrival (ascending id). */
export function slotsOf(rows: { id: number; tier: TierId }[]): Map<number, number> {
  const next = new Map<TierId, number>();
  const slots = new Map<number, number>();
  for (const r of [...rows].sort((a, b) => a.id - b.id)) {
    const n = next.get(r.tier) ?? 0;
    slots.set(r.id, n);
    next.set(r.tier, n + 1);
  }
  return slots;
}

/** Tiles of ring d, as offsets from the centre. */
function ring(d: number): Tile[] {
  const out: Tile[] = [];
  for (let x = -d; x <= d; x++) for (let y = -d; y <= d; y++) if (Math.max(Math.abs(x), Math.abs(y)) === d) out.push({ x, y });
  return out;
}

const isLane = (t: Tile) => t.x === 0 || t.y === 0;
const k = (t: Tile) => `${t.x},${t.y}`;

function lotsFor(s: number): Record<MilestoneId, Tile> {
  return {
    choyxona: { x: -s - 1, y: s }, // left on screen
    novvoyxona: { x: s, y: -s - 1 }, // right
    bozor: { x: -s - 1, y: -s - 1 }, // back
    maydon: { x: s, y: s }, // front
  };
}

export function layoutTown(code: string, crowd: Record<TierId, number>): Town {
  // Everything is built as offsets from the centre, so a slot keeps its place next to the hovli
  // when the town grows; offsets also seed the tie-break, for the same reason.
  const order = (a: Tile, b: Tile) =>
    a.x * a.x + a.y * a.y - (b.x * b.x + b.y * b.y) || hashString(`${code}:${a.x}:${a.y}`) - hashString(`${code}:${b.x}:${b.y}`);

  const plots = {} as Record<TierId, Tile[]>;
  const bands = {} as Record<TierId, Band>;
  const roadRings: number[] = [];
  let lots = lotsFor(FIRST_RING);
  let next = FIRST_RING;

  for (const { id: tier } of TIERS) {
    const start = next;
    const need = Math.max(0, crowd[tier] ?? 0) + RESERVE[tier];
    if (tier === "street") lots = lotsFor(start);
    const lotKeys = new Set(
      tier === "street" ? Object.values(lots).flatMap((l) => [k(l), k({ x: l.x + 1, y: l.y }), k({ x: l.x, y: l.y + 1 }), k({ x: l.x + 1, y: l.y + 1 })]) : [],
    );
    const list: Tile[] = [];
    let rings = 0;
    while (rings < MIN_RINGS[tier] || list.length < need) {
      list.push(...ring(start + rings).filter((t) => !isLane(t) && !lotKeys.has(k(t))).sort(order));
      rings++;
    }
    plots[tier] = list;
    bands[tier] = { start, rings };
    roadRings.push(start + rings);
    next = start + rings + 1;
  }

  const lastRing = next - 1; // the road after the far band
  // Two rings of margin outside it: trees on the inner one, the skin's frame on the outer one.
  const centre = lastRing + 2;
  const size = 2 * centre + 1;
  const at = (t: Tile): Tile => ({ x: t.x + centre, y: t.y + centre });

  const roads: Tile[] = [];
  for (let d = FIRST_RING; d <= centre; d++) {
    const onRoad = roadRings.includes(d);
    for (const t of ring(d)) if (onRoad || isLane(t)) roads.push(t);
  }

  const empty = [
    ...plots.nextdoor.slice(crowd.nextdoor, crowd.nextdoor + RESERVE.nextdoor),
    ...plots.street.slice(crowd.street, crowd.street + RESERVE.street),
  ];
  const free = [...TIERS.flatMap(({ id }) => plots[id].slice(Math.max(0, crowd[id] ?? 0) + RESERVE[id])), ...ring(lastRing + 1).filter((t) => !isLane(t) && !(Math.abs(t.x) === Math.abs(t.y)))];
  const trees = free.filter((t) => hashString(`t:${code}:${t.x}:${t.y}`) % 100 < TREE_PERCENT);
  const lamps = roads.filter((t) => (((t.x + t.y) % 3) + 3) % 3 === 0);

  return {
    size,
    centre,
    roads: roads.map(at),
    plots: Object.fromEntries(TIERS.map(({ id }) => [id, plots[id].map(at)])) as Record<TierId, Tile[]>,
    empty: empty.map(at),
    lots: Object.fromEntries(Object.entries(lots).map(([id, l]) => [id, at(l)])) as Record<MilestoneId, Tile>,
    bands,
    trees: trees.map(at),
    lamps: lamps.map(at),
  };
}
