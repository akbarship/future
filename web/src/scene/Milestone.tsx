import type { MilestoneId } from "../../../shared/mahalla";
import { mix, type Palette } from "./palettes";

interface Props {
  id: MilestoneId;
  x: number; // left edge
  y: number; // ground line
  w: number;
  h: number;
  pal: Palette;
  fade: number;
  open: boolean;
}

/**
 * The four shared buildings of a mahalla. Until a milestone is reached the same drawing is shown
 * as a dashed outline (class mh-ghost), so the owner sees what is going to stand there.
 */
export function MilestoneBuilding({ id, x, y, w, h, pal, fade, open }: Props) {
  const f = (c: string) => mix(c, pal.haze, fade);
  const wall = f(pal.walls[0]);
  const shade = f(mix(pal.walls[0], "#3a2a3a", 0.3));
  const roof = f(pal.roofs[0]);
  const door = f(pal.doors[0]);
  const accent = f(pal.doors[Math.min(2, pal.doors.length - 1)]);
  const snow = f(pal.snow);
  const light = mix(pal.light, pal.haze, fade * 0.5);
  const dark = f(pal.dark);

  return (
    <g transform={`translate(${x} ${y})`} className={open ? undefined : "mh-ghost"}>
      {id === "choyxona" && (
        <g>
          {/* low hall with an open ayvon and a so'ri in front */}
          <rect x={0} y={-h * 0.6} width={w} height={h * 0.6} rx={1.2} fill={wall} />
          <rect x={w * 0.42} y={-h * 0.5} width={w * 0.58} height={h * 0.5} fill={dark} opacity={0.8} />
          {[0.42, 0.61, 0.8, 0.96].map((p) => (
            <rect key={p} x={w * p} y={-h * 0.5} width={w * 0.04} height={h * 0.5} fill={snow} />
          ))}
          <rect x={w * 0.5} y={-h * 0.34} width={w * 0.2} height={h * 0.16} fill={light} className="mh-win" />
          <rect x={w * 0.1} y={-h * 0.46} width={w * 0.15} height={h * 0.2} rx={0.6} fill={light} className="mh-win" />
          <path d={`M${w * 0.27} 0V${-h * 0.3}a${w * 0.055} ${w * 0.055} 0 0 1 ${w * 0.11} 0V0Z`} fill={door} />
          <rect x={-2.5} y={-h * 0.6 - h * 0.1} width={w + 5} height={h * 0.1} rx={0.8} fill={roof} />
          <rect x={-3.2} y={-h * 0.6 - h * 0.18} width={w + 6.4} height={h * 0.1} rx={h * 0.05} fill={snow} />
          {/* so'ri */}
          <rect x={w * 0.5} y={-h * 0.13} width={w * 0.4} height={h * 0.05} rx={0.6} fill={shade} />
          <path d={`M${w * 0.54} ${-h * 0.08}V0M${w * 0.86} ${-h * 0.08}V0`} stroke={shade} strokeWidth={1.2} />
          {/* lantern on a bracket */}
          <path d={`M${w * 0.02} ${-h * 0.6}v${h * 0.12}`} stroke={roof} strokeWidth={0.8} />
          <rect x={w * 0.02 - 2} y={-h * 0.48} width={4} height={5.5} rx={1} fill={light} className="mh-win" />
        </g>
      )}

      {id === "novvoyxona" && (
        <g>
          {/* bakery: a small room and a clay tandir with a glowing mouth */}
          <rect x={0} y={-h * 0.62} width={w * 0.62} height={h * 0.62} rx={1.2} fill={wall} />
          <rect x={w * 0.34} y={-h * 0.46} width={w * 0.18} height={h * 0.2} rx={0.6} fill={light} className="mh-win" />
          <path d={`M${w * 0.08} 0V${-h * 0.34}a${w * 0.09} ${w * 0.09} 0 0 1 ${w * 0.18} 0V0Z`} fill={door} />
          <rect x={-2} y={-h * 0.62 - h * 0.1} width={w * 0.62 + 4} height={h * 0.1} rx={0.8} fill={roof} />
          <rect x={-2.6} y={-h * 0.62 - h * 0.18} width={w * 0.62 + 5.2} height={h * 0.1} rx={h * 0.05} fill={snow} />
          <path d={`M${w * 0.66} 0V${-h * 0.2}a${w * 0.17} ${h * 0.26} 0 0 1 ${w * 0.34} 0V0Z`} fill={shade} />
          <ellipse cx={w * 0.83} cy={-h * 0.19} rx={w * 0.085} ry={h * 0.09} fill={light} className="mh-win" />
          <path d={`M${w * 0.72} ${-h * 0.4}a${w * 0.11} ${h * 0.07} 0 0 1 ${w * 0.22} 0Z`} fill={snow} />
        </g>
      )}

      {id === "bozor" && (
        <g>
          {/* market: an arcade under a low dome, striped awnings over the stalls */}
          <rect x={0} y={-h * 0.56} width={w} height={h * 0.56} rx={1.2} fill={wall} />
          {[0.07, 0.385, 0.7].map((p) => (
            <path key={p} d={`M${w * p} 0V${-h * 0.26}a${w * 0.115} ${w * 0.115} 0 0 1 ${w * 0.23} 0V0Z`} fill={dark} opacity={0.85} />
          ))}
          <rect x={w * 0.12} y={-h * 0.15} width={w * 0.13} height={h * 0.09} fill={light} className="mh-win" />
          <rect x={w * 0.75} y={-h * 0.15} width={w * 0.13} height={h * 0.09} fill={light} className="mh-win" />
          {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
            <path
              key={i}
              d={`M${(w / 8) * i} ${-h * 0.56}h${w / 8}l${i < 4 ? -2 : 2} ${h * 0.13}h${-w / 8}Z`}
              fill={i % 2 ? snow : accent}
              transform={`translate(${i < 4 ? -1 : 1} 0)`}
            />
          ))}
          <path d={`M${w * 0.3} ${-h * 0.56}a${w * 0.2} ${h * 0.36} 0 0 1 ${w * 0.4} 0Z`} fill={f(pal.doors[0])} />
          <path d={`M${w * 0.36} ${-h * 0.72}a${w * 0.14} ${h * 0.2} 0 0 1 ${w * 0.28} 0Z`} fill={snow} />
        </g>
      )}

      {id === "maydon" && (
        <g>
          {/* square: a round basin, frozen over, between two lamps */}
          <ellipse cx={w / 2} cy={-h * 0.1} rx={w * 0.34} ry={h * 0.13} fill={shade} />
          <ellipse cx={w / 2} cy={-h * 0.14} rx={w * 0.29} ry={h * 0.09} fill={f("#9fd6e8")} />
          <path d={`M${w / 2 - 1.4} ${-h * 0.14}V${-h * 0.46}h2.8V${-h * 0.14}Z`} fill={wall} />
          <ellipse cx={w / 2} cy={-h * 0.46} rx={w * 0.1} ry={h * 0.05} fill={snow} />
          {[0.08, 0.92].map((p) => (
            <g key={p}>
              <path d={`M${w * p} 0V${-h * 0.78}`} stroke={roof} strokeWidth={1.2} />
              <circle cx={w * p} cy={-h * 0.84} r={h * 0.075} fill={light} className="mh-win" />
              <path d={`M${w * p - 3} ${-h * 0.9}h6`} stroke={snow} strokeWidth={1.4} strokeLinecap="round" />
            </g>
          ))}
        </g>
      )}
    </g>
  );
}
