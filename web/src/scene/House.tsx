import { mix, rng, type Palette } from "./palettes";

export type RoofType = "flat" | "gable" | "ayvon";

/** Everything that makes one house differ from the next. Derived from a seed, so it is stable. */
export interface HouseLook {
  wall: string;
  roof: string;
  door: string;
  roofType: RoofType;
  windows: 1 | 2;
  tall: number; // height factor around 1
}

export function lookFor(seed: number, p: Palette): HouseLook {
  const r = rng(seed * 7919 + 13);
  const pick = <T,>(arr: T[]) => arr[Math.floor(r() * arr.length)];
  return {
    wall: pick(p.walls),
    roof: pick(p.roofs),
    door: pick(p.doors),
    roofType: pick<RoofType>(["flat", "gable", "gable", "ayvon"]),
    windows: r() > 0.45 ? 2 : 1,
    tall: 0.92 + r() * 0.16,
  };
}

interface HouseProps {
  x: number; // centre
  y: number; // ground line
  w: number;
  h: number;
  look: HouseLook;
  pal: Palette;
  /** 0 = right here, 1 = lost in the haze. Back rows pass a larger value. */
  fade?: number;
  bandFill?: string | null;
  className?: string;
}

function archPath(x: number, w: number, h: number): string {
  const r = w / 2;
  return `M${x} 0V${-(h - r)}A${r} ${r} 0 0 1 ${x + w} ${-(h - r)}V0Z`;
}

export function House({ x, y, w, h: baseH, look, pal, fade = 0, bandFill, className }: HouseProps) {
  const h = baseH * look.tall;
  const f = (c: string) => (fade ? mix(c, pal.haze, fade) : c);
  const wall = f(look.wall);
  const wallShade = f(mix(look.wall, "#3a2a3a", 0.28));
  const roof = f(look.roof);
  const door = f(look.door);
  const doorLine = f(mix(look.door, "#0a0e29", 0.45));
  const snow = f(pal.snow);
  const light = fade ? mix(pal.light, pal.haze, fade * 0.5) : pal.light;

  const wh = h * 0.64; // wall height
  const top = -wh;
  const half = w / 2;
  const slab = h * 0.09;

  const dw = w * (look.roofType === "ayvon" ? 0.22 : 0.25);
  const dh = wh * 0.64;
  const ww = w * 0.19;
  const wwh = wh * 0.3;
  const wy = -wh * 0.74;

  // Door and window placement by variant.
  let doorX: number;
  let windowXs: number[];
  if (look.roofType === "ayvon") {
    doorX = -half + w * 0.1;
    windowXs = [-half + w * 0.42];
  } else if (look.windows === 2) {
    doorX = -dw / 2;
    windowXs = [-half + w * 0.1, half - w * 0.1 - ww];
  } else {
    doorX = -half + w * 0.16;
    windowXs = [half - w * 0.16 - ww];
  }

  return (
    <g transform={`translate(${x} ${y})`} className={className}>
      <rect x={-half} y={top} width={w} height={wh} rx={1.2} fill={wall} />
      {/* side shade gives the wall a little volume */}
      <rect x={half - w * 0.12} y={top} width={w * 0.12} height={wh} fill={wallShade} opacity={0.45} />
      {bandFill && <rect x={-half} y={top} width={w} height={Math.max(2.5, wh * 0.15)} fill={bandFill} opacity={1 - fade * 0.6} />}

      {look.roofType === "ayvon" && (
        <g>
          <rect x={half - w * 0.36} y={top + wh * 0.16} width={w * 0.36} height={wh * 0.84} fill={f(pal.dark)} opacity={0.75} />
          <rect x={half - w * 0.36} y={top + wh * 0.16} width={w * 0.045} height={wh * 0.84} fill={snow} opacity={0.9} />
          <rect x={half - w * 0.045} y={top + wh * 0.16} width={w * 0.045} height={wh * 0.84} fill={snow} opacity={0.9} />
          <rect x={half - w * 0.3} y={-wh * 0.36} width={w * 0.24} height={wh * 0.2} fill={light} className="mh-win" />
        </g>
      )}

      {windowXs.map((wx, i) => (
        <g key={i}>
          <rect x={wx} y={wy} width={ww} height={wwh} rx={0.6} fill={light} className="mh-win" />
          <path d={`M${wx + ww / 2} ${wy}v${wwh}M${wx} ${wy + wwh / 2}h${ww}`} stroke={wallShade} strokeWidth={Math.max(0.5, w * 0.014)} />
        </g>
      ))}

      <path d={archPath(doorX, dw, dh)} fill={door} />
      <path d={`M${doorX + dw / 2} ${-dh + dw * 0.18}V0`} stroke={doorLine} strokeWidth={Math.max(0.5, w * 0.014)} />

      {look.roofType === "gable" ? (
        <g>
          <path d={`M${-half - 3} ${top}L0 ${top - h * 0.36}L${half + 3} ${top}Z`} fill={roof} />
          <path
            d={`M${-half * 0.86} ${top - h * 0.05}L0 ${top - h * 0.36 - 2}L${half * 0.86} ${top - h * 0.05}Q${half * 0.42} ${top - h * 0.02} 0 ${top - h * 0.1}Q${-half * 0.42} ${top - h * 0.02} ${-half * 0.86} ${top - h * 0.05}Z`}
            fill={snow}
          />
        </g>
      ) : (
        <g>
          <rect x={-half - 1.8} y={top - slab} width={w + 3.6} height={slab} rx={0.8} fill={roof} />
          <rect x={-half - 2.4} y={top - slab - h * 0.075} width={w + 4.8} height={h * 0.095} rx={h * 0.047} fill={snow} />
          <circle cx={-half * 0.35} cy={top - slab - h * 0.07} r={h * 0.06} fill={snow} />
          <circle cx={half * 0.5} cy={top - slab - h * 0.065} r={h * 0.045} fill={snow} />
        </g>
      )}

      <rect x={-half} y={-1.4} width={w} height={1.4} fill={wallShade} opacity={0.7} />
    </g>
  );
}

/** Height of a drawn house above its ground line, so things can be placed on top of it. */
export function houseTop(h: number, look: HouseLook): number {
  const hh = h * look.tall;
  return look.roofType === "gable" ? hh * 0.64 + hh * 0.36 + 2 : hh * 0.64 + hh * 0.17;
}

/** The dashed outline of a plot where nobody lives yet. */
export function EmptyPlot({ x, y, w, h, stroke, opacity = 0.5 }: { x: number; y: number; w: number; h: number; stroke: string; opacity?: number }) {
  const wh = h * 0.64;
  return (
    <g transform={`translate(${x} ${y})`} opacity={opacity} fill="none" stroke={stroke} strokeWidth={1} strokeLinecap="round">
      <path d={`M${-w / 2} 0V${-wh}L0 ${-h}L${w / 2} ${-wh}V0`} strokeDasharray="2.6 3.2" />
      <path d={`M0 ${-wh * 0.62}v${wh * 0.36}M${-wh * 0.18} ${-wh * 0.44}h${wh * 0.36}`} />
    </g>
  );
}
