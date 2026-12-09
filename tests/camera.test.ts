import { describe, expect, it } from "vitest";
import { clampView, fitView, focusOn, panBy, zoomAt, type Limits, type View } from "../web/src/scene/iso/camera";

const vw = 390, vh = 800;
const bounds: Limits["bounds"] = [-800, -110, 800, 816];
const fit = fitView(bounds, vw, vh, { top: 40, bottom: 200 });
const lim: Limits = { bounds, minW: fit.w / 8, maxW: fit.w, aspect: vh / vw };
const v: View = focusOn([0, 400], fit.w / 3, vw, vh, lim);

const world = (view: View, px: number, py: number) => [view.x + (px / vw) * view.w, view.y + (py / vh) * view.h];

describe("camera", () => {
  it("fitView shows the whole town between the insets", () => {
    const s = vw / fit.w;
    expect(bounds[0]).toBeGreaterThanOrEqual(fit.x - 0.01);
    expect(bounds[2]).toBeLessThanOrEqual(fit.x + fit.w + 0.01);
    expect((bounds[1] - fit.y) * s).toBeGreaterThanOrEqual(40 - 0.01);
    expect((bounds[3] - fit.y) * s).toBeLessThanOrEqual(vh - 200 + 0.01);
  });

  it("zoomAt keeps the world point under the cursor", () => {
    const before = world(v, 150, 300);
    const after = world(zoomAt(v, 1.5, 150, 300, vw, vh, lim), 150, 300);
    expect(after[0]).toBeCloseTo(before[0]);
    expect(after[1]).toBeCloseTo(before[1]);
  });

  it("respects minW and maxW", () => {
    expect(zoomAt(v, 1e6, 0, 0, vw, vh, lim).w).toBeCloseTo(lim.minW);
    expect(zoomAt(v, 1e-6, 0, 0, vw, vh, lim).w).toBeCloseTo(lim.maxW);
  });

  it("never loses the town when panned far away", () => {
    for (const [dx, dy] of [[1e6, 1e6], [-1e6, -1e6], [1e6, -1e6]]) {
      const c = panBy(v, dx, dy, vw, vh, lim);
      const overlapX = Math.min(c.x + c.w, bounds[2]) - Math.max(c.x, bounds[0]);
      const overlapY = Math.min(c.y + c.h, bounds[3]) - Math.max(c.y, bounds[1]);
      expect(overlapX).toBeGreaterThanOrEqual(c.w * 0.35 - 0.01);
      expect(overlapY).toBeGreaterThanOrEqual(c.h * 0.35 - 0.01);
    }
  });

  it("keeps the screen's aspect ratio", () => {
    const z = zoomAt(v, 2, 10, 10, vw, vh, lim);
    expect(z.h / z.w).toBeCloseTo(vh / vw);
    expect(clampView({ ...v, w: 1e9, h: 1 }, lim).h / clampView({ ...v, w: 1e9, h: 1 }, lim).w).toBeCloseTo(vh / vw);
  });

  it("focusOn centres the point a little above the middle", () => {
    const f = focusOn([0, 400], fit.w / 3, vw, vh, lim);
    expect(f.x + f.w / 2).toBeCloseTo(0);
    expect(f.y + f.h * 0.42).toBeCloseTo(400);
  });
});
