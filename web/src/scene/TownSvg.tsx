// Renders a town scene (draw list) as SVG. No effects and no browser APIs, so it also works in
// renderToStaticMarkup for the story card.

import { memo, useId, useMemo, type ReactNode } from "react";
import type { Scene } from "./iso/buildTown";
import type { View } from "./iso/camera";
import type { Hit, Item, Shape } from "./iso/shapes";
import { paletteFor, rng } from "./palettes";

interface Props {
  scene: Scene;
  view: View;
  skin: string;
  lod?: boolean; // plain houses, for far zoom
  visible?: (i: Item) => boolean; // culling
  hidden?: (h: Hit) => boolean; // e.g. a house that has not landed yet
  classFor?: (h: Hit) => string | undefined; // e.g. "town-drop" for the arriving house
  width?: number;
  height?: number;
  className?: string;
  animate?: boolean; // smoke, twinkle and walkers; off for reduced motion
  layer?: Layer; // "all" for one picture (cards); the live map draws "still" under "motion"
  children?: ReactNode; // drawn on top, in scene units (bubbles)
}

const FONT = { display: "Unbounded, system-ui, sans-serif", body: "Manrope, system-ui, sans-serif" };

export function hitKey(h: Hit): string {
  return h.kind === "house" ? `house:${h.tier}:${h.slot}` : h.kind === "lot" ? `lot:${h.id}` : "owner";
}

/**
 * Smoke and twinkle run as SMIL, not CSS: a CSS animation inside an SVG repaints the whole SVG every
 * frame, while SMIL repaints only the shape. `animate` false draws them still (cards, reduced motion).
 */
function Motion({ s }: { s: Extract<Shape, { k: "circle" }> }) {
  const begin = `${-(s.delay ?? 0)}s`;
  if (s.cls === "twinkle") return <animate attributeName="opacity" values="1;0.35;1" dur="2.4s" begin={begin} repeatCount="indefinite" />;
  return (
    <>
      <animate attributeName="opacity" values="0;0.55;0" keyTimes="0;0.2;1" dur="3.6s" begin={begin} repeatCount="indefinite" />
      <animate attributeName="cy" values={`${s.cy};${s.cy - 26}`} dur="3.6s" begin={begin} repeatCount="indefinite" />
      <animate attributeName="cx" values={`${s.cx};${s.cx + 6}`} dur="3.6s" begin={begin} repeatCount="indefinite" />
      <animate attributeName="r" values={`${s.r * 0.6};${s.r * 1.7}`} dur="3.6s" begin={begin} repeatCount="indefinite" />
    </>
  );
}

export function ShapeEl({ s, animate = true }: { s: Shape; animate?: boolean }) {
  switch (s.k) {
    case "poly":
      return <polygon points={s.pts.join(" ")} fill={s.fill} stroke={s.stroke} strokeWidth={s.sw} strokeDasharray={s.dash} opacity={s.opacity} />;
    case "path":
      return <path d={s.d} fill={s.fill} stroke={s.stroke} strokeWidth={s.sw} strokeDasharray={s.dash} opacity={s.opacity} />;
    case "circle":
      return (
        <circle cx={s.cx} cy={s.cy} r={s.r} fill={s.fill} opacity={s.cls === "smoke" && !animate ? 0 : s.opacity} className={s.cls ? `town-${s.cls}` : undefined}>
          {s.cls && animate && <Motion s={s} />}
        </circle>
      );
    case "text":
      return (
        <text x={s.x} y={s.y} textAnchor="middle" fontFamily={FONT[s.font]} fontWeight={s.font === "display" ? 700 : 800} fontSize={s.size} fill={s.fill}>
          {s.text}
        </text>
      );
  }
}

const WALKER_COATS = ["#c8553d", "#1fa9a5", "#e0a43a", "#7fa0ff"];

// Memoised, so a camera commit only mounts and unmounts items instead of re-rendering every shape.
const ShapeList = memo(function ShapeList({ shapes, animate = true }: { shapes: Shape[]; animate?: boolean }) {
  return (
    <>
      {shapes.map((s, j) => (
        <ShapeEl key={j} s={s} animate={animate} />
      ))}
    </>
  );
});

export type Layer = "all" | "still" | "motion";

// Animated shapes live in their own small overlay SVG on the live map: any change inside an SVG
// repaints all of it, and the town itself is thousands of shapes.
const isMotion = (s: Shape) => s.k === "circle" && !!s.cls;
const parts = new WeakMap<Shape[], { still: Shape[]; motion: Shape[] }>();
function partsOf(shapes: Shape[]) {
  let p = parts.get(shapes);
  if (!p) {
    p = { still: shapes.filter((s) => !isMotion(s)), motion: shapes.filter(isMotion) };
    parts.set(shapes, p);
  }
  return p;
}

const ItemG = memo(function ItemG({ it, lod, cls, animate, layer }: { it: Item; lod: boolean; cls?: string; animate: boolean; layer: Layer }) {
  const all = lod ? it.lod : it.shapes;
  const shapes = layer === "all" ? all : partsOf(all)[layer];
  if (layer === "motion" && shapes.length === 0) return null;
  return (
    <g data-hit={layer !== "motion" && it.hit ? hitKey(it.hit) : undefined} className={cls}>
      <ShapeList shapes={shapes} animate={animate} />
    </g>
  );
});

export function TownSvg({ scene, view, skin, lod, visible, hidden, classFor, width, height, className, animate = true, layer = "all", children }: Props) {
  const pal = paletteFor(skin);
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const [bx0, by0, bx1] = scene.bounds;
  const stars = useMemo(() => {
    const r = rng(scene.town.size * 7 + 3);
    return Array.from({ length: 70 }, () => ({ x: bx0 - 400 + r() * (bx1 - bx0 + 800), y: by0 - 700 + r() * 700, r: r() * 1.2 + 0.3, o: 0.3 + r() * 0.6 }));
  }, [scene.town.size, bx0, by0, bx1]);

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`}
      width={width}
      height={height}
      preserveAspectRatio="xMidYMid slice"
    >
      <defs>
        <linearGradient id={`sky${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={pal.sky[0]} />
          <stop offset="0.55" stopColor={pal.sky[1]} />
          <stop offset="1" stopColor={pal.sky[2]} />
        </linearGradient>
        <radialGradient id="glow">
          <stop offset="0" stopColor={pal.light} stopOpacity="0.75" />
          <stop offset="1" stopColor={pal.light} stopOpacity="0" />
        </radialGradient>
      </defs>
      {layer !== "motion" && (
        <>
          <rect x={bx0 - 4000} y={by0 - 4000} width={bx1 - bx0 + 8000} height={8000 + scene.bounds[3] - by0} fill={`url(#sky${uid})`} />
          {stars.map((s, i) => (
            <circle key={i} cx={s.x} cy={s.y} r={s.r} fill="#ffffff" opacity={s.o} />
          ))}
          <ShapeList shapes={scene.ground} />
        </>
      )}
      {animate &&
        layer !== "motion" &&
        scene.walkerPath &&
        WALKER_COATS.map((coat, i) => (
          <g key={i}>
            <circle cy={-9} r={2.6} fill="#e9c9a8" />
            <rect x={-2.6} y={-6.5} width={5.2} height={7.5} rx={1.8} fill={coat} />
            <animateMotion
              dur={`${40 + i * 8}s`}
              repeatCount="indefinite"
              begin={`${-i * 11}s`}
              path={scene.walkerPath}
              {...(i % 2 ? { keyPoints: "1;0", keyTimes: "0;1", calcMode: "linear" } : {})}
            />
          </g>
        ))}
      {scene.items.map((it, i) => {
        if (visible && !visible(it)) return null;
        if (it.hit && hidden?.(it.hit)) return null;
        return <ItemG key={i} it={it} lod={!!lod} cls={it.hit ? classFor?.(it.hit) : undefined} animate={animate} layer={layer} />;
      })}
      {children}
    </svg>
  );
}
