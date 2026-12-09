// Camera for the town map. A View is the SVG viewBox in scene units; vw and vh are the element's size in px.
// Pure functions: gestures call these and the map applies the result.

export interface View {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Limits {
  bounds: [number, number, number, number]; // scene x0, y0, x1, y1
  minW: number; // closest zoom
  maxW: number; // farthest zoom
  aspect: number; // vh / vw of the element
}

const SHOW = 0.35; // at least this much of the view stays over the town

/** The whole town, fitted between a top and a bottom inset (header, bottom sheet). */
export function fitView(bounds: Limits["bounds"], vw: number, vh: number, insets: { top: number; bottom: number }): View {
  const [x0, y0, x1, y1] = bounds;
  const bw = x1 - x0, bh = y1 - y0;
  const avail = Math.max(1, vh - insets.top - insets.bottom);
  const s = Math.min(vw / bw, avail / bh);
  return { x: x0 + bw / 2 - vw / s / 2, y: y0 + bh / 2 - (insets.top + avail / 2) / s, w: vw / s, h: vh / s };
}

function axis(pos: number, size: number, lo: number, hi: number): number {
  const need = Math.min(size * SHOW, hi - lo);
  return Math.min(Math.max(pos, lo - (size - need)), hi - need);
}

export function clampView(v: View, lim: Limits): View {
  const w = Math.min(Math.max(v.w, lim.minW), lim.maxW);
  const h = w * lim.aspect;
  // zoom keeps the view's centre when the size was clamped
  const cx = v.x + v.w / 2, cy = v.y + v.h / 2;
  const [x0, y0, x1, y1] = lim.bounds;
  return { x: axis(cx - w / 2, w, x0, x1), y: axis(cy - h / 2, h, y0, y1), w, h };
}

export function zoomAt(v: View, factor: number, px: number, py: number, vw: number, vh: number, lim: Limits): View {
  const ux = v.x + (px / vw) * v.w, uy = v.y + (py / vh) * v.h;
  const w = Math.min(Math.max(v.w / factor, lim.minW), lim.maxW);
  const h = w * lim.aspect;
  return clampView({ x: ux - (px / vw) * w, y: uy - (py / vh) * h, w, h }, lim);
}

export function panBy(v: View, dxPx: number, dyPx: number, vw: number, vh: number, lim: Limits): View {
  return clampView({ ...v, x: v.x - (dxPx * v.w) / vw, y: v.y - (dyPx * v.h) / vh }, lim);
}

/** A view w wide with pt at fraction fy of the height (a little above the middle by default). */
export function focusOn(pt: [number, number], w: number, vw: number, vh: number, lim: Limits, fy = 0.42): View {
  const cw = Math.min(Math.max(w, lim.minW), lim.maxW);
  const h = (cw * vh) / vw;
  return clampView({ x: pt[0] - cw / 2, y: pt[1] - h * fy, w: cw, h }, lim);
}
