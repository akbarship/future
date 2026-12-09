// The draw list: plain data the renderers turn into SVG (or canvas). Builders never return JSX,
// so the same scene can feed the live map, the story card and a canvas fallback.

import type { MilestoneId } from "../../../../shared/mahalla";
import type { TierId } from "../../../../shared/score";
import { P } from "./project";

export type Shape =
  | { k: "poly"; pts: number[]; fill: string; stroke?: string; sw?: number; dash?: string; opacity?: number }
  | { k: "circle"; cx: number; cy: number; r: number; fill: string; opacity?: number; cls?: "smoke" | "twinkle"; delay?: number }
  | { k: "path"; d: string; fill: string; stroke?: string; sw?: number; dash?: string; opacity?: number }
  | { k: "text"; x: number; y: number; text: string; size: number; fill: string; font: "display" | "body" };

export type Hit = { kind: "owner" } | { kind: "house"; tier: TierId; slot: number; me?: boolean } | { kind: "lot"; id: MilestoneId };

export interface Item {
  depth: number; // centre x + y in tiles: painter order
  box: [number, number, number, number]; // screen x0, y0, x1, y1, for culling
  shapes: Shape[];
  lod: Shape[]; // plain version for far zoom: no windows, no smoke
  hit?: Hit;
  anchor?: [number, number]; // screen point above the roof, for bubbles and the camera
  tag?: "frame"; // the skin's frame around the town
}

type Pt = [number, number];

const r1 = (v: number) => Math.round(v * 10) / 10;

export function poly(pts: Pt[], fill: string, extra: Omit<Extract<Shape, { k: "poly" }>, "k" | "pts" | "fill"> = {}): Shape {
  return { k: "poly", pts: pts.flatMap(([x, y]) => [r1(x), r1(y)]), fill, ...extra };
}

/** A box on tiles x0..x1, y0..y1 from height z0, h tall: the two faces the camera sees, then the top. */
export function box(x0: number, y0: number, x1: number, y1: number, z0: number, h: number, top: string, left: string, right: string): Shape[] {
  return [
    poly([P(x0, y1, z0), P(x1, y1, z0), P(x1, y1, z0 + h), P(x0, y1, z0 + h)], left),
    poly([P(x1, y0, z0), P(x1, y1, z0), P(x1, y1, z0 + h), P(x1, y0, z0 + h)], right),
    poly([P(x0, y0, z0 + h), P(x1, y0, z0 + h), P(x1, y1, z0 + h), P(x0, y1, z0 + h)], top),
  ];
}

/** A rectangle on the left (front-left, y = const) face. */
export function onLeft(y: number, a0: number, a1: number, z0: number, z1: number, fill: string): Shape {
  return poly([P(a0, y, z0), P(a1, y, z0), P(a1, y, z1), P(a0, y, z1)], fill);
}

/** A rectangle on the right (front-right, x = const) face. */
export function onRight(x: number, a0: number, a1: number, z0: number, z1: number, fill: string): Shape {
  return poly([P(x, a0, z0), P(x, a1, z0), P(x, a1, z1), P(x, a0, z1)], fill);
}

/** Screen-space bounding box of a list of shapes. */
export function boundsOf(shapes: Shape[]): [number, number, number, number] {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const add = (x: number, y: number) => {
    if (x < x0) x0 = x;
    if (y < y0) y0 = y;
    if (x > x1) x1 = x;
    if (y > y1) y1 = y;
  };
  for (const s of shapes) {
    if (s.k === "poly") for (let i = 0; i < s.pts.length; i += 2) add(s.pts[i], s.pts[i + 1]);
    else if (s.k === "circle") {
      add(s.cx - s.r, s.cy - s.r - (s.cls === "smoke" ? 30 : 0));
      add(s.cx + s.r + (s.cls === "smoke" ? 8 : 0), s.cy + s.r);
    } else if (s.k === "text") {
      const w = s.text.length * s.size * 0.62;
      add(s.x - w / 2, s.y - s.size);
      add(s.x + w / 2, s.y + s.size * 0.4);
    } else {
      const nums = s.d.match(/-?\d+(\.\d+)?/g)?.map(Number) ?? [];
      for (let i = 0; i + 1 < nums.length; i += 2) add(nums[i], nums[i + 1]);
    }
  }
  if (x0 === Infinity) return [0, 0, 0, 0];
  return [r1(x0), r1(y0), r1(x1), r1(y1)];
}
