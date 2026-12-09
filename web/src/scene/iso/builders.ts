// Builders for everything on the town map. Each returns draw-list data (see shapes.ts).

import type { MilestoneId } from "../../../../shared/mahalla";
import type { TierId } from "../../../../shared/score";
import type { Tile, Town } from "../../../../shared/town";
import { mix, rng, type Palette } from "../palettes";
import { P, TW } from "./project";
import { boundsOf, box, onLeft, onRight, poly, type Hit, type Item, type Shape } from "./shapes";

export type Mode = "live" | "still" | "card";

export interface Ctx {
  pal: Palette;
  mode: Mode;
}

export const SLAB = 16; // how deep the town's edge looks

const MILESTONE_LABEL: Record<MilestoneId, string> = { choyxona: "Choyxona", novvoyxona: "Novvoyxona", bozor: "Bozor", maydon: "Maydon" };

// ---------- colours ----------

const shadeL = (p: Palette, c: string) => mix(c, p.sky[1], 0.12);
const shadeR = (p: Palette, c: string) => mix(c, p.sky[1], 0.38);
const snowTop = (p: Palette) => mix(p.snow, "#c9d1f0", 0.2);
const wood = { top: "#7b5b44", side: "#5c4433", dark: "#4e3a2d" };

function item(shapes: Shape[], depth: number, extra: Partial<Item> = {}): Item {
  return { depth, box: boundsOf([...shapes, ...(extra.lod ?? [])]), shapes, lod: extra.lod ?? shapes, ...extra };
}

function smoke(ctx: Ctx, x: number, y: number, r: () => number): Shape[] {
  if (ctx.mode === "card") return [];
  return [0, 1, 2].map((i) => ({ k: "circle", cx: x, cy: y, r: 2.6, fill: "#c8cdee", cls: "smoke", delay: Math.round((i * 1.2 + r()) * 100) / 100 }) as Shape);
}

/** Text chip above a building. Locked chips are dashed. Card mode has no text, so no chip. */
function chip(ctx: Ctx, x: number, y: number, text: string, locked: boolean): Shape[] {
  if (ctx.mode === "card") return [];
  const w = text.length * 5.8 + 18;
  const h = 18;
  const c = 6;
  const pts: [number, number][] = [
    [x - w / 2 + c, y - h / 2], [x + w / 2 - c, y - h / 2], [x + w / 2, y - h / 2 + c], [x + w / 2, y + h / 2 - c],
    [x + w / 2 - c, y + h / 2], [x - w / 2 + c, y + h / 2], [x - w / 2, y + h / 2 - c], [x - w / 2, y - h / 2 + c],
  ];
  return [
    poly(pts, locked ? mix(ctx.pal.sky[0], ctx.pal.sky[1], 0.5) : ctx.pal.light, locked ? { stroke: "#8c95d6", sw: 1, dash: "3 2", opacity: 0.92 } : {}),
    { k: "text", x, y: y + 3.6, text, size: 10, fill: locked ? "#dfe3ff" : "#2a1a00", font: "body" },
  ];
}

/** Wall band of the skin: a stripe under the roofline on both visible faces. */
function band(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, h: number): Shape[] {
  const { pal } = ctx;
  if (pal.band === "none" || pal.bandColors.length === 0) return [];
  const a = pal.bandColors[0];
  const b = pal.bandColors[1] ?? a;
  return [onLeft(y1, x0, x1, h - 5, h - 2, a), onLeft(y1, x0, x1, h - 2, h - 1, b), onRight(x1, y0, y1, h - 5, h - 2, shadeR(pal, a))];
}

// ---------- houses ----------

export function house(ctx: Ctx, t: Tile, seed: number, tier: TierId, hit: Hit): Item {
  const { pal } = ctx;
  const r = rng(seed);
  const pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)];
  const ins = 0.14 + r() * 0.07;
  const x0 = t.x + ins, x1 = t.x + 1 - ins, y0 = t.y + ins, y1 = t.y + 1 - ins;
  const xm = (x0 + x1) / 2, ym = (y0 + y1) / 2;
  const wall = pick(pal.walls), roof = pick(pal.roofs), door = pick(pal.doors);
  const lit = () => (r() < 0.7 ? pal.light : pal.dark);
  const h = (tier === "far" ? 14 : 18) + r() * 10;
  const roll = r();
  const type = roll < 0.45 ? "flat" : roll < 0.8 ? "gable" : "ayvon";
  const yard = poly([P(t.x + 0.06, t.y + 0.06), P(t.x + 0.94, t.y + 0.06), P(t.x + 0.94, t.y + 0.94), P(t.x + 0.06, t.y + 0.94)], mix(pal.ground[3], pal.snow, 0.14));

  const s: Shape[] = [yard];
  let top = h;
  if (type === "gable") {
    const rr = 9, o = 0.05;
    top = h + rr;
    s.push(...box(x0, y0, x1, y1, 0, h, wall, shadeL(pal, wall), shadeR(pal, wall)));
    s.push(...band(ctx, x0, y0, x1, y1, h));
    s.push(onLeft(y1, xm - 0.07, xm + 0.07, 0, 11, door), onLeft(y1, x0 + 0.08, x0 + 0.2, 6, 12, lit()), onRight(x1, ym - 0.08, ym + 0.08, 7, 13, lit()));
    s.push(poly([P(x0 - o, y0 - o, h), P(x1 + o, y0 - o, h), P(x1 + o, ym, h + rr), P(x0 - o, ym, h + rr)], mix(roof, pal.snow, 0.35)));
    s.push(poly([P(x0 - o, y1 + o, h), P(x1 + o, y1 + o, h), P(x1 + o, ym, h + rr), P(x0 - o, ym, h + rr)], snowTop(pal)));
    s.push(poly([P(x0 - o, y1 + o, h), P(x1 + o, y1 + o, h), P(x1 + o, y1 + o, h - 1.6), P(x0 - o, y1 + o, h - 1.6)], roof));
    s.push(poly([P(x1, y0, h), P(x1, y1, h), P(x1, ym, h + rr)], shadeR(pal, wall)));
  } else if (type === "flat") {
    s.push(...box(x0, y0, x1, y1, 0, h, roof, shadeL(pal, wall), shadeR(pal, wall)));
    s.push(poly([P(x0 + 0.05, y0 + 0.05, h), P(x1 - 0.05, y0 + 0.05, h), P(x1 - 0.05, y1 - 0.05, h), P(x0 + 0.05, y1 - 0.05, h)], snowTop(pal)));
    s.push(...band(ctx, x0, y0, x1, y1, h));
    s.push(onLeft(y1, xm - 0.07, xm + 0.07, 0, 11, door), onLeft(y1, x0 + 0.07, x0 + 0.19, 6, 12, lit()), onLeft(y1, x1 - 0.19, x1 - 0.07, 6, 12, lit()));
    s.push(onRight(x1, ym - 0.08, ym + 0.08, 7, 13, lit()));
    if (r() < 0.6) {
      s.push(...box(x0 + 0.15, y0 + 0.12, x0 + 0.27, y0 + 0.24, h, 7, "#6b5a5c", "#55474a", "#3e3438"));
      const [sx, sy] = P(x0 + 0.21, y0 + 0.18, h + 9);
      s.push(...smoke(ctx, sx, sy, r));
      top = h + 7;
    }
  } else {
    const yb = y1 - 0.3;
    s.push(...box(x0, y0, x1, yb, 0, h, roof, shadeL(pal, wall), shadeR(pal, wall)));
    s.push(...band(ctx, x0, y0, x1, yb, h));
    s.push(onLeft(yb, xm - 0.07, xm + 0.07, 0, 11, door), onLeft(yb, x0 + 0.07, x0 + 0.19, 6, 12, lit()));
    s.push(onRight(x1, (y0 + yb) / 2 - 0.07, (y0 + yb) / 2 + 0.07, 7, 13, lit()));
    s.push(poly([P(x0 + 0.04, y0 + 0.04, h), P(x1 - 0.04, y0 + 0.04, h), P(x1 - 0.04, yb - 0.04, h), P(x0 + 0.04, yb - 0.04, h)], snowTop(pal)));
    for (const cx of [x0 + 0.04, xm - 0.02, x1 - 0.08]) s.push(...box(cx, y1 - 0.08, cx + 0.04, y1 - 0.04, 0, h - 4, wood.top, wood.top, wood.side));
    s.push(...box(x0 - 0.02, yb, x1 + 0.02, y1 + 0.02, h - 4, 3, snowTop(pal), "#6b4f3c", wood.dark));
  }

  const lod = [yard, ...box(x0, y0, x1, y1, 0, h, snowTop(pal), shadeL(pal, wall), shadeR(pal, wall))];
  if (hit.kind === "house" && hit.me) {
    // The viewer's own house: a ring on the ground and a pin above the roof, in every zoom.
    const ring = Array.from({ length: 18 }, (_, i) => P(t.x + 0.5 + Math.cos((i / 18) * 2 * Math.PI) * 0.62, t.y + 0.5 + Math.sin((i / 18) * 2 * Math.PI) * 0.62));
    const mark = poly(ring, "none", { stroke: "#5fd6d0", sw: 2, opacity: 0.9 });
    const [px, py] = P(t.x + 0.5, t.y + 0.5, top + 22);
    const pin: Shape[] = [
      poly([[px, py + 13], [px - 5, py + 6], [px + 5, py + 6]], "#1fa9a5"),
      { k: "circle", cx: px, cy: py, r: 9, fill: "#1fa9a5" },
      { k: "circle", cx: px, cy: py, r: 3.4, fill: "#ffffff" },
    ];
    s.splice(1, 0, mark);
    s.push(...pin);
    lod.splice(1, 0, mark);
    lod.push(...pin);
    return item(s, t.x + t.y + 1, { lod, hit, anchor: [px, py - 12] });
  }
  return item(s, t.x + t.y + 1, { lod, hit, anchor: P(t.x + 0.5, t.y + 0.5, top + 10) });
}

// ---------- the owner's hovli ----------

export function hovli(ctx: Ctx, c: number, initial: string): Item {
  const { pal } = ctx;
  const a = c - 1, b = c + 2;
  const wallC = pal.walls[0];
  const capT = mix(pal.snow, "#c9d1f0", 0.15);
  const wt = 0.09, wh = 8;
  const s: Shape[] = [];
  s.push(poly([P(a, a), P(b, a), P(b, b), P(a, b)], mix(pal.ground[3], pal.snow, 0.22)));
  // back walls
  s.push(...box(a, a, b, a + wt, 0, wh, capT, shadeL(pal, wallC), shadeR(pal, wallC)));
  s.push(...box(a, a, a + wt, b, 0, wh, capT, shadeL(pal, wallC), shadeR(pal, wallC)));
  // main house with a gable roof
  const mw = pal.walls[pal.walls.length - 1];
  const x0 = a + 0.25, y0 = a + 0.25, x1 = b - 0.25, y1 = a + 1.05, h = 28, rr = 12, ym = (y0 + y1) / 2;
  s.push(...box(x0, y0, x1, y1, 0, h, mw, shadeL(pal, mw), shadeR(pal, mw)));
  s.push(...band(ctx, x0, y0, x1, y1, h));
  for (let i = 0; i < 5; i++) {
    const q = x0 + 0.15 + i * 0.48;
    s.push(onLeft(y1, q, q + 0.22, 8, 19, i === 2 ? pal.doors[0] : pal.light));
  }
  s.push(poly([P(x0 - 0.06, y0 - 0.06, h), P(x1 + 0.06, y0 - 0.06, h), P(x1 + 0.06, ym, h + rr), P(x0 - 0.06, ym, h + rr)], mix(pal.roofs[0], pal.snow, 0.35)));
  s.push(poly([P(x0 - 0.06, y1 + 0.06, h), P(x1 + 0.06, y1 + 0.06, h), P(x1 + 0.06, ym, h + rr), P(x0 - 0.06, ym, h + rr)], capT));
  s.push(poly([P(x1, y0, h), P(x1, y1, h), P(x1, ym, h + rr)], shadeR(pal, mw)));
  // wing with a flat roof
  const wx0 = b - 1.05, wy0 = y1, wx1 = b - 0.25, wy1 = b - 0.7;
  s.push(...box(wx0, wy0, wx1, wy1, 0, 22, pal.roofs[0], shadeL(pal, mw), shadeR(pal, mw)));
  s.push(poly([P(wx0 + 0.05, wy0 + 0.05, 22), P(wx1 - 0.05, wy0 + 0.05, 22), P(wx1 - 0.05, wy1 - 0.05, 22), P(wx0 + 0.05, wy1 - 0.05, 22)], capT));
  s.push(onLeft(wy1, wx0 + 0.15, wx0 + 0.35, 7, 16, pal.light), onLeft(wy1, wx1 - 0.35, wx1 - 0.15, 7, 16, pal.light), onRight(wx1, wy0 + 0.25, wy0 + 0.5, 7, 16, pal.light));
  // so'ri with a rug, and a pomegranate tree
  s.push(...box(a + 0.35, b - 1.25, a + 1.05, b - 0.55, 0, 5, "#c8553d", "#6b4f3c", wood.dark));
  s.push(poly([P(a + 0.45, b - 1.15, 5), P(a + 0.95, b - 1.15, 5), P(a + 0.95, b - 0.65, 5), P(a + 0.45, b - 0.65, 5)], "#e0a43a"));
  const [tx, ty] = P(a + 1.55, b - 0.85);
  s.push(poly([[tx - 1, ty], [tx + 1, ty], [tx + 1, ty - 8], [tx - 1, ty - 8]], "#4a3a33"));
  s.push({ k: "circle", cx: tx, cy: ty - 14, r: 9, fill: "#2f6f5e" }, { k: "circle", cx: tx - 2, cy: ty - 17, r: 5, fill: pal.snow, opacity: 0.9 });
  s.push({ k: "circle", cx: tx + 4, cy: ty - 11, r: 1.8, fill: "#c8553d" }, { k: "circle", cx: tx - 4, cy: ty - 12, r: 1.8, fill: "#c8553d" });
  // string lights across the yard
  const [l1x, l1y] = P(a + 0.2, b - 0.2, 14), [l2x, l2y] = P(b - 0.2, a + 1.2, 18);
  const bulbs = [pal.light, "#ff7b6b", "#7fe3d8"];
  for (let i = 0; i <= 9; i++) {
    const t = i / 9;
    s.push({ k: "circle", cx: l1x + (l2x - l1x) * t, cy: l1y + (l2y - l1y) * t + Math.sin(t * Math.PI) * 6, r: 1.4, fill: bulbs[i % 3], ...(ctx.mode === "card" ? {} : { cls: "twinkle" as const, delay: i * 0.25 }) });
  }
  // front walls with the carved gate on the front lane (x = c)
  s.push(...box(a, b - wt, c + 0.25, b, 0, wh, capT, shadeL(pal, wallC), shadeR(pal, wallC)));
  s.push(...box(c + 0.25, b - wt - 0.02, c + 0.75, b + 0.02, 0, wh + 9, "#3b2e2a", "#8a5a3c", "#6b4532"));
  s.push(onLeft(b + 0.02, c + 0.32, c + 0.68, 0, wh + 5, pal.doors[0]), onLeft(b + 0.02, c + 0.48, c + 0.52, 0, wh + 5, mix(pal.doors[0], "#000000", 0.35)));
  if (pal.band !== "none") s.push(onLeft(b + 0.02, c + 0.25, c + 0.75, wh + 6, wh + 8, pal.bandColors[0]));
  s.push(...box(c + 0.75, b - wt, b, b, 0, wh, capT, shadeL(pal, wallC), shadeR(pal, wallC)));
  s.push(...box(b - wt, a, b, b - wt, 0, wh, capT, shadeL(pal, wallC), shadeR(pal, wallC)));
  // the owner's pin
  const [px, py] = P(c + 0.5, c + 0.5, h + rr + 30);
  s.push(poly([[px, py + 14], [px - 5, py + 7], [px + 5, py + 7]], pal.light));
  s.push({ k: "circle", cx: px, cy: py, r: 10, fill: pal.light }, { k: "circle", cx: px, cy: py, r: 8, fill: "#c8553d" });
  if (ctx.mode !== "card" && initial) s.push({ k: "text", x: px, y: py + 3.5, text: initial, size: 9, fill: "#ffffff", font: "display" });

  return item(s, 2 * c + 1, { hit: { kind: "owner" }, anchor: [px, py - 14] });
}

// ---------- milestones ----------

export function milestone(ctx: Ctx, lot: Tile, id: MilestoneId, open: boolean, left: number): Item {
  const { pal } = ctx;
  const { x, y } = lot;
  const x0 = x + 0.15, y0 = y + 0.15, x1 = x + 1.85, y1 = y + 1.85;
  const s: Shape[] = [poly([P(x, y), P(x + 2, y), P(x + 2, y + 2), P(x, y + 2)], pal.ground[2])];
  const label = (z: number, text: string, locked: boolean) => {
    const [lx, ly] = P(x + 1, y + 1, z);
    return chip(ctx, lx, ly, text, locked);
  };
  const r = rng(x * 131 + y * 17);

  if (!open) {
    s.push(poly([P(x0, y0), P(x1, y0), P(x1, y1), P(x0, y1)], "none", { stroke: "#c5ccf3", sw: 1.2, dash: "4 3", opacity: 0.8 }));
    const h = 20;
    const ghost = { stroke: "#c5ccf3", sw: 1, dash: "3 3", opacity: 0.35 };
    const line = (pts: [number, number][]) => ({ k: "path", d: "M" + pts.map((p) => `${Math.round(p[0] * 10) / 10},${Math.round(p[1] * 10) / 10}`).join(" L"), fill: "none", ...ghost }) as Shape;
    s.push(line([P(x0, y1, 0), P(x0, y1, h), P(x1, y1, h), P(x1, y1, 0)]), line([P(x1, y1, h), P(x1, y0, h), P(x1, y0, 0)]), line([P(x0, y1, h), P(x0, y0, h), P(x1, y0, h)]));
    s.push(...label(36, `${left} qo'shni qoldi`, true));
  } else if (id === "choyxona") {
    const w = pal.walls[pal.walls.length > 2 ? 2 : 0];
    const yb = y1 - 0.55;
    s.push(...box(x0, y0, x1, yb, 0, 24, pal.roofs[0], shadeL(pal, w), shadeR(pal, w)));
    s.push(poly([P(x0 + 0.06, y0 + 0.06, 24), P(x1 - 0.06, y0 + 0.06, 24), P(x1 - 0.06, yb - 0.06, 24), P(x0 + 0.06, yb - 0.06, 24)], snowTop(pal)));
    s.push(...band(ctx, x0, y0, x1, yb, 24));
    for (let i = 0; i < 4; i++) {
      const q = x0 + 0.2 + i * 0.38;
      s.push(onLeft(yb, q, q + 0.2, 5, 15, pal.light));
    }
    for (const cx of [x0 + 0.05, x0 + 0.6, x1 - 0.6, x1 - 0.09]) s.push(...box(cx, y1 - 0.12, cx + 0.05, y1 - 0.07, 0, 18, wood.top, wood.top, wood.side));
    s.push(...box(x0 - 0.04, yb, x1 + 0.04, y1 + 0.02, 18, 3, snowTop(pal), "#6b4f3c", wood.dark));
    const [lx, ly] = P(x0 + 0.2, y1 - 0.05, 19), [rx, ry] = P(x1 - 0.1, y1 - 0.05, 19);
    for (let i = 0; i <= 6; i++) {
      const t = i / 6;
      s.push({ k: "circle", cx: lx + (rx - lx) * t, cy: ly + (ry - ly) * t + Math.sin(t * Math.PI) * 4, r: 1.5, fill: i % 2 ? pal.light : "#ff7b6b", ...(ctx.mode === "card" ? {} : { cls: "twinkle" as const, delay: i * 0.3 }) });
    }
    s.push(...label(46, MILESTONE_LABEL[id], false));
  } else if (id === "novvoyxona") {
    const w = pal.walls[0];
    const xe = x1 - 0.6, ye = y1 - 0.4, o = 0.05, ym = (y0 + ye) / 2, h = 20, rr = 10;
    s.push(...box(x0, y0, xe, ye, 0, h, w, shadeL(pal, w), shadeR(pal, w)));
    s.push(...band(ctx, x0, y0, xe, ye, h));
    s.push(poly([P(x0 - o, y0 - o, h), P(xe + o, y0 - o, h), P(xe + o, ym, h + rr), P(x0 - o, ym, h + rr)], mix(pal.roofs[0], pal.snow, 0.35)));
    s.push(poly([P(x0 - o, ye + o, h), P(xe + o, ye + o, h), P(xe + o, ym, h + rr), P(x0 - o, ym, h + rr)], snowTop(pal)));
    s.push(poly([P(xe, y0, h), P(xe, ye, h), P(xe, ym, h + rr)], shadeR(pal, w)));
    s.push(onLeft(ye, x0 + 0.3, x0 + 0.6, 0, 12, pal.doors[0]), onLeft(ye, x0 + 0.8, xe - 0.2, 6, 13, pal.light));
    // tandir: a clay dome with a glowing mouth
    const [tx, ty] = P(x1 - 0.3, y1 - 0.15);
    const tr = 11;
    const dome: [number, number][] = [];
    for (let i = 0; i <= 12; i++) {
      const ang = Math.PI + (i / 12) * Math.PI;
      dome.push([tx + Math.cos(ang) * tr, ty + Math.sin(ang) * tr]);
    }
    s.push(poly([...dome, [tx + tr, ty + 3], [tx - tr, ty + 3]], "#b9794f"));
    s.push(poly([[tx - 4, ty - 2], [tx + 4, ty - 2], [tx + 3, ty - 7], [tx - 3, ty - 7]], "#ff9a3c"));
    s.push(...smoke(ctx, tx, ty - tr, r));
    s.push(...label(46, MILESTONE_LABEL[id], false));
  } else if (id === "bozor") {
    const awnings = ["#c8553d", pal.doors[0], "#e0a43a"];
    for (let i = 0; i < 3; i++) {
      const q = x0 + i * 0.58;
      s.push(...box(q, y0 + 0.3, q + 0.46, y1 - 0.3, 0, 12, "#3d2f2b", "#a98a6a", "#7d6650"));
      s.push(poly([P(q - 0.03, y1 - 0.3, 14), P(q + 0.49, y1 - 0.3, 14), P(q + 0.49, y1 - 0.05, 9), P(q - 0.03, y1 - 0.05, 9)], awnings[i]));
    }
    s.push(...label(36, MILESTONE_LABEL[id], false));
  } else {
    const [mx, my] = P(x + 1, y + 1);
    const ring = (rx: number, ry: number) => Array.from({ length: 20 }, (_, i) => [mx + Math.cos((i / 20) * 2 * Math.PI) * rx, my + Math.sin((i / 20) * 2 * Math.PI) * ry] as [number, number]);
    s.push(poly(ring(TW * 0.55, TW * 0.28), mix(pal.ground[1], pal.sky[1], 0.2), { stroke: "#c5ccf3", sw: 1.5 }));
    s.push(poly(ring(TW * 0.3, TW * 0.15), "#5fb7d9", { opacity: 0.8 }));
    for (const [lx, ly] of [P(x + 0.2, y + 0.2), P(x + 1.8, y + 0.2), P(x + 1.8, y + 1.8), P(x + 0.2, y + 1.8)]) {
      s.push(poly([[lx - 0.6, ly], [lx + 0.6, ly], [lx + 0.6, ly - 16], [lx - 0.6, ly - 16]], "#151a40"));
      s.push({ k: "circle", cx: lx, cy: ly - 16, r: 7, fill: "url(#glow)" }, { k: "circle", cx: lx, cy: ly - 16, r: 1.6, fill: pal.light });
    }
    s.push(...label(30, MILESTONE_LABEL[id], false));
  }
  return item(s, x + y + 2, { hit: { kind: "lot", id } });
}

// ---------- small things ----------

export function tree(ctx: Ctx, t: Tile, seed: number): Item {
  const r = rng(seed);
  const [x, y] = P(t.x + 0.3 + r() * 0.4, t.y + 0.3 + r() * 0.4);
  const w = 4 + r() * 2, h = 13 + r() * 6, b = y - 3;
  const s: Shape[] = [
    poly([[x - 0.8, y], [x + 0.8, y], [x + 0.8, b], [x - 0.8, b]], "#4a3a33"),
    poly([[x - w, b], [x, b], [x, b - h]], "#2f6f5e"),
    poly([[x, b], [x + w, b], [x, b - h]], "#225446"),
    poly([[x - w * 0.45, b - h * 0.55], [x + w * 0.45, b - h * 0.55], [x, b - h]], ctx.pal.snow),
  ];
  return item(s, t.x + t.y + 1);
}

export function lamp(ctx: Ctx, t: Tile): Item {
  const [x, y] = P(t.x + 0.5, t.y + 0.5);
  const h = 16;
  const s: Shape[] = [
    poly([[x - 0.6, y], [x + 0.6, y], [x + 0.6, y - h], [x - 0.6, y - h]], "#151a40"),
    // static glow: hundreds of lamps twinkling would repaint the whole map every frame
    { k: "circle", cx: x, cy: y - h, r: 9, fill: "url(#glow)" },
    { k: "circle", cx: x, cy: y - h, r: 1.6, fill: ctx.pal.light },
  ];
  return item(s, t.x + t.y + 0.9);
}

export function emptyPlot(ctx: Ctx, t: Tile): Item {
  const i = 0.16;
  const [cx, cy] = P(t.x + 0.5, t.y + 0.5);
  const s: Shape[] = [poly([P(t.x + i, t.y + i), P(t.x + 1 - i, t.y + i), P(t.x + 1 - i, t.y + 1 - i), P(t.x + i, t.y + 1 - i)], "none", { stroke: "#b9c2ee", sw: 1, dash: "3 2.5", opacity: 0.7 })];
  s.push(poly([[cx - 4, cy - 0.7], [cx + 4, cy - 0.7], [cx + 4, cy + 0.7], [cx - 4, cy + 0.7]], "#cdd4f6", { opacity: 0.75 }));
  s.push(poly([[cx - 0.7, cy - 4], [cx + 0.7, cy - 4], [cx + 0.7, cy + 4], [cx - 0.7, cy + 4]], "#cdd4f6", { opacity: 0.75 }));
  return item(s, t.x + t.y);
}

// ---------- the ground ----------

const diamond = (x: number, y: number, w = 1) => {
  const pts = [P(x, y), P(x + w, y), P(x + w, y + w), P(x, y + w)];
  return "M" + pts.map((p) => `${Math.round(p[0] * 10) / 10},${Math.round(p[1] * 10) / 10}`).join(" L") + " Z";
};

export function ground(ctx: Ctx, town: Town): Shape[] {
  const { pal } = ctx;
  const n = town.size;
  const motif = pal.groundMotif;
  const sand = "#c9a46e";
  const base = motif === "sand" ? mix(pal.ground[3], sand, 0.2) : pal.ground[3];
  const road = motif === "sand" ? mix(pal.ground[0], sand, 0.25) : motif === "brick" ? mix(pal.ground[0], pal.bandColors[0], 0.45) : pal.ground[0];
  const roadPath = town.roads.map((t) => diamond(t.x, t.y)).join(" ");
  const slabL = mix(pal.sky[1], "#000000", 0.15), slabR = mix(pal.sky[1], "#000000", 0.35);
  const [lx, ly] = P(0, n), [bx, by] = P(n, n), [rx, ry] = P(n, 0);
  const grid: string[] = [];
  for (let i = 0; i <= n; i++) {
    const [ax, ay] = P(i, 0), [ex, ey] = P(i, n), [fx, fy] = P(0, i), [gx, gy] = P(n, i);
    grid.push(`M${ax},${ay} L${ex},${ey}`, `M${fx},${fy} L${gx},${gy}`);
  }
  return [
    poly([[lx, ly], [bx, by], [bx, by + SLAB], [lx, ly + SLAB]], slabL),
    poly([[rx, ry], [bx, by], [bx, by + SLAB], [rx, ry + SLAB]], slabR),
    { k: "path", d: diamond(0, 0, n), fill: base },
    { k: "path", d: grid.join(" "), fill: "none", stroke: mix(base, pal.sky[1], 0.25), sw: 0.6, opacity: 0.6 },
    { k: "path", d: roadPath, fill: road },
    ...roadMotif(ctx, town, roadPath),
  ];
}

function roadMotif(ctx: Ctx, town: Town, roadPath: string): Shape[] {
  const { pal } = ctx;
  switch (pal.groundMotif) {
    case "tilekerb":
      return [{ k: "path", d: roadPath, fill: "none", stroke: pal.bandColors[2] ?? pal.bandColors[0], sw: 1.2, opacity: 0.8 }];
    case "brick":
      return [{ k: "path", d: roadPath, fill: "none", stroke: pal.bandColors[1] ?? pal.bandColors[0], sw: 0.8, opacity: 0.4 }];
    case "ikat": {
      // small diamonds down every road tile, cycling through the ikat colours
      const byColour = new Map<string, string[]>();
      for (const t of town.roads) {
        const colour = pal.bandColors[(((t.x + t.y) % pal.bandColors.length) + pal.bandColors.length) % pal.bandColors.length];
        const list = byColour.get(colour) ?? [];
        list.push(diamond(t.x + 0.32, t.y + 0.32, 0.36));
        byColour.set(colour, list);
      }
      return [...byColour].map(([fill, ds]) => ({ k: "path", d: ds.join(" "), fill, opacity: 0.75 }) as Shape);
    }
    default:
      return [];
  }
}

// ---------- the skin's frame around the town ----------

/** Tiles of the outer margin ring along the two back edges (top-left and top-right on screen). */
function backEdge(town: Town): { t: Tile; side: "x" | "y" }[] {
  const out: { t: Tile; side: "x" | "y" }[] = [];
  for (let i = 0; i < town.size; i++) {
    if (i === town.centre) continue; // the lanes run out here
    out.push({ t: { x: i, y: 0 }, side: "y" });
    if (i > 0) out.push({ t: { x: 0, y: i }, side: "x" });
  }
  return out;
}

function frameItem(shapes: Shape[], depth: number): Item {
  return { ...item(shapes, depth), tag: "frame" };
}

function poplar(ctx: Ctx, t: Tile, seed: number): Item {
  const r = rng(seed);
  const [x, y] = P(t.x + 0.5, t.y + 0.5);
  const h = 24 + r() * 12, w = 4.5, b = y - 2;
  return frameItem(
    [
      poly([[x - 0.8, y], [x + 0.8, y], [x + 0.8, b], [x - 0.8, b]], "#4a3a33"),
      poly([[x, b - h], [x - w, b - h * 0.55], [x - w * 0.8, b - h * 0.15], [x, b]], "#2f5f52"),
      poly([[x, b - h], [x + w, b - h * 0.55], [x + w * 0.8, b - h * 0.15], [x, b]], "#224a40"),
      poly([[x, b - h], [x - w * 0.6, b - h * 0.62], [x - w * 0.2, b - h * 0.6]], ctx.pal.snow, { opacity: 0.85 }),
    ],
    t.x + t.y + 1,
  );
}

function dome(cx: number, cy: number, rx: number, ry: number, fill: string, rib: string): Shape[] {
  const pts: [number, number][] = [];
  for (let i = 0; i <= 14; i++) {
    const a = Math.PI + (i / 14) * Math.PI;
    pts.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]);
  }
  const ribs = [-0.5, 0, 0.5].map((f) => ({ k: "path", d: `M${Math.round((cx + f * rx) * 10) / 10},${Math.round(cy * 10) / 10} L${Math.round(cx * 10) / 10},${Math.round((cy - ry) * 10) / 10}`, fill: "none", stroke: rib, sw: 1, opacity: 0.6 }) as Shape);
  return [poly(pts, fill), ...ribs, poly([[cx - 1, cy - ry], [cx + 1, cy - ry], [cx, cy - ry - 6]], "#e8c66a")];
}

function madrasa(ctx: Ctx, x: number, y: number, big: boolean): Item {
  const { pal } = ctx;
  const w = pal.walls[0];
  const tile = pal.bandColors[0] ?? "#1d6fb8", turq = pal.bandColors[2] ?? "#19a8b8", cream = pal.bandColors[1] ?? pal.snow;
  const span = big ? 2 : 1, h = big ? 24 : 16;
  const x0 = x + 0.1, y0 = y + 0.1, x1 = x + span - 0.1, y1 = y + span - 0.1;
  const s: Shape[] = [...box(x0, y0, x1, y1, 0, h, snowTop(pal), shadeL(pal, w), shadeR(pal, w)), ...band(ctx, x0, y0, x1, y1, h)];
  if (big) {
    s.push(...box(x0 + 0.5, y1 - 0.1, x1 - 0.5, y1 + 0.05, 0, h + 12, tile, tile, shadeR(pal, tile)));
    s.push(onLeft(y1 + 0.05, x0 + 0.65, x1 - 0.65, 0, h + 4, pal.dark), onLeft(y1 + 0.05, x0 + 0.5, x1 - 0.5, h + 9, h + 11, cream));
    for (const [mx, my] of [[x0 + 0.05, y1 - 0.3], [x1 - 0.3, y0 + 0.05]] as [number, number][]) {
      s.push(...box(mx, my, mx + 0.24, my + 0.24, 0, 54, turq, cream, shadeR(pal, cream)));
      for (const z of [14, 28, 42]) s.push(onLeft(my + 0.24, mx, mx + 0.24, z, z + 3, tile), onRight(mx + 0.24, my, my + 0.24, z, z + 3, shadeR(pal, tile)));
      const [tx, ty] = P(mx + 0.12, my + 0.12, 54);
      s.push(poly([[tx - 4, ty], [tx + 4, ty], [tx, ty - 8]], turq));
    }
  }
  const [cx, cy] = P(x + span / 2, y + span / 2, h);
  s.push(...dome(cx, cy, big ? 17 : 10, big ? 22 : 13, turq, cream));
  return frameItem(s, x + y + span);
}

function wallRun(ctx: Ctx, t: Tile, side: "x" | "y", front: boolean, h: number, colour: string): Item {
  const { pal } = ctx;
  const n0 = front ? 0.4 : 0.15, n1 = front ? 0.85 : 0.6;
  const [x0, y0, x1, y1] = side === "y" ? [t.x, t.y + n0, t.x + 1, t.y + n1] : [t.x + n0, t.y, t.x + n1, t.y + 1];
  const top = mix(colour, pal.snow, 0.45);
  const s: Shape[] = box(x0, y0, x1, y1, 0, h, top, shadeL(pal, colour), shadeR(pal, colour));
  // crenels: two merlons per tile
  for (const f of [0.1, 0.6]) {
    const [a0, b0, a1, b1] = side === "y" ? [x0 + f, y0, x0 + f + 0.28, y1] : [x0, y0 + f, x1, y0 + f + 0.28];
    s.push(...box(a0, b0, a1, b1, h, 4, top, shadeL(pal, colour), shadeR(pal, colour)));
  }
  return frameItem(s, t.x + t.y + 1);
}

function tower(ctx: Ctx, t: Tile, h: number, colour: string): Item {
  const { pal } = ctx;
  const top = mix(colour, pal.snow, 0.45);
  const s = [
    ...box(t.x + 0.05, t.y + 0.05, t.x + 0.95, t.y + 0.95, 0, h * 0.6, top, shadeL(pal, colour), shadeR(pal, colour)),
    ...box(t.x + 0.12, t.y + 0.12, t.x + 0.88, t.y + 0.88, h * 0.6, h * 0.4, top, shadeL(pal, mix(colour, "#ffffff", 0.06)), shadeR(pal, colour)),
  ];
  return frameItem(s, t.x + t.y + 1.2);
}

function rugLine(ctx: Ctx, t: Tile, side: "x" | "y", i: number): Item {
  const { pal } = ctx;
  const cols = pal.bandColors;
  const s: Shape[] = [];
  const post = (a: number, b: number) => box(a, b, a + 0.06, b + 0.06, 0, 24, "#5c4433", "#7b5b44", "#5c4433");
  if (side === "y") {
    s.push(...post(t.x, t.y + 0.4));
    for (let k = 0; k < 4; k++) s.push(onLeft(t.y + 0.43, t.x + 0.12, t.x + 0.88, 6 + k * 4, 10 + k * 4, cols[(i + k) % cols.length]));
  } else {
    s.push(...post(t.x + 0.4, t.y));
    for (let k = 0; k < 4; k++) s.push(onRight(t.x + 0.43, t.y + 0.12, t.y + 0.88, 6 + k * 4, 10 + k * 4, shadeR(pal, cols[(i + k) % cols.length])));
  }
  return frameItem(s, t.x + t.y + 1);
}

export function frame(ctx: Ctx, town: Town): Item[] {
  const { pal } = ctx;
  const n = town.size, c = town.centre;
  switch (pal.frame) {
    case "poplars":
      return backEdge(town).map(({ t }) => poplar(ctx, t, t.x * 31 + t.y * 17 + n));
    case "domes":
      return [madrasa(ctx, 0, 0, true), madrasa(ctx, n - 2, 0, false), madrasa(ctx, 0, n - 2, false)];
    case "rugs":
      return backEdge(town).filter(({ t }) => (t.x + t.y) % 2 === 0).map(({ t, side }, i) => rugLine(ctx, t, side, i));
    case "fort": {
      const brick = pal.walls[0];
      // towers on the corner, every fifth tile and on both sides of each lane's gate
      return backEdge(town).map(({ t, side }) => ((t.x + t.y) % 5 === 0 || Math.abs(t.x + t.y - c) === 1 ? tower(ctx, t, 32, brick) : wallRun(ctx, t, side, false, 22, brick)));
    }
    case "citywall": {
      const clay = pal.walls[0];
      const out: Item[] = [];
      for (let i = 0; i < n; i++) {
        if (i === c) continue; // gates where the lanes leave town
        const corner = i === 0 || i === n - 1;
        const isTower = corner || i % 4 === 0 || Math.abs(i - c) === 1;
        const runs: [Tile, "x" | "y", boolean][] = [
          [{ x: i, y: 0 }, "y", false],
          [{ x: 0, y: i }, "x", false],
          [{ x: i, y: n - 1 }, "y", true],
          [{ x: n - 1, y: i }, "x", true],
        ];
        for (const [t, side, front] of runs) {
          if (!front && side === "x" && i === 0) continue; // (0,0) already done by the y run
          out.push(isTower ? tower(ctx, t, front ? 16 : 24, clay) : wallRun(ctx, t, side, front, front ? 9 : 15, clay));
        }
      }
      return out;
    }
  }
}

/** A 3x3 patch with one house and a piece of the skin's frame, for the skin picker. */
export function framePiece(ctx: Ctx): Item[] {
  const { pal } = ctx;
  switch (pal.frame) {
    case "poplars":
      return [poplar(ctx, { x: 0, y: 0 }, 5), poplar(ctx, { x: 1, y: 0 }, 9), poplar(ctx, { x: 0, y: 1 }, 13)];
    case "domes":
      return [madrasa(ctx, 0, 0, false)];
    case "rugs":
      return [rugLine(ctx, { x: 1, y: 0 }, "y", 0), rugLine(ctx, { x: 0, y: 1 }, "x", 1)];
    case "fort":
    case "citywall": {
      const tall = pal.frame === "fort" ? 22 : 15;
      return [tower(ctx, { x: 0, y: 0 }, tall + 10, pal.walls[0]), wallRun(ctx, { x: 1, y: 0 }, "y", false, tall, pal.walls[0]), wallRun(ctx, { x: 0, y: 1 }, "x", false, tall, pal.walls[0])];
    }
  }
}
