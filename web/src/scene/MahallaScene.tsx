import { useId } from "react";
import { MILESTONES, ROW_CAPACITY, ROW_ORDER, layout, type MilestoneId } from "../../../shared/mahalla";
import type { TierId } from "../../../shared/score";
import { EmptyPlot, House, houseTop, lookFor } from "./House";
import { MilestoneBuilding } from "./Milestone";
import { hashString, mix, paletteFor, rng, type Palette } from "./palettes";

export interface SceneHouse {
  seed: number;
  name: string;
  photo: string | null;
  tier: TierId;
  me?: boolean; // the viewer's own house
  anon?: boolean; // somebody lives here, but the viewer is not told who
}

interface Props {
  owner: { name: string; photo: string | null };
  houses: SceneHouse[]; // best neighbours first
  /** Total neighbours, which decides the open buildings. Defaults to houses.length. */
  count?: number;
  /** Neighbours that exist but were not passed in `houses`, per row. */
  overflow?: Partial<Record<TierId, number>>;
  skin: string;
  /** "card" draws a still picture with no text and no photos, safe to paint on a canvas. */
  mode?: "live" | "card";
  /** Plays the moving-in animation on the viewer's own house. */
  arriving?: boolean;
  /** SVG preserveAspectRatio, for a scene that fills a box of any shape (the dashboard). */
  fit?: string;
}

export const SCENE_W = 390;
export const SCENE_H = 466;

interface RowSpec {
  y: number;
  w: number;
  h: number;
  fade: number;
  xs: number[]; // slot centres, closest to the owner first
  avatar: number; // radius, 0 = none
  more: [number, number]; // where the "+N" marker goes
}

const ROWS: Record<TierId, RowSpec> = {
  nextdoor: { y: 438, w: 56, h: 56, fade: 0, xs: [109, 281, 49, 341], avatar: 11, more: [366, 366] },
  street: { y: 336, w: 44, h: 44, fade: 0.14, xs: [208, 160, 256, 112, 304], avatar: 8.5, more: [316, 276] },
  mahalla: { y: 250, w: 34, h: 34, fade: 0.32, xs: [184, 222, 146, 260, 108, 298], avatar: 5.5, more: [306, 204] },
  far: { y: 172, w: 21, h: 20, fade: 0.52, xs: [195, 150, 240, 105, 285, 60, 330], avatar: 0, more: [350, 146] },
};

const SPOTS: Record<MilestoneId, { x: number; y: number; w: number; h: number; fade: number }> = {
  choyxona: { x: 6, y: 336, w: 74, h: 50, fade: 0.14 },
  novvoyxona: { x: 332, y: 336, w: 52, h: 42, fade: 0.14 },
  bozor: { x: 8, y: 250, w: 74, h: 40, fade: 0.32 },
  maydon: { x: 322, y: 250, w: 60, h: 38, fade: 0.32 },
};

const OWNER = { x: 195, y: 438, w: 92, h: 76 };

function shortName(name: string): string {
  const first = name.trim().split(/\s+/)[0] ?? "";
  return first.length > 9 ? `${first.slice(0, 8)}…` : first;
}

export function MahallaScene({ owner, houses, count, overflow, skin, mode = "live", arriving, fit }: Props) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const pal = paletteFor(skin);
  const live = mode === "live";
  const total = count ?? houses.length;
  const rows = layout(houses);
  const bandFill = pal.band === "none" ? null : `url(#${uid}-band)`;
  const stars = rng(5);
  const flakes = rng(11);

  return (
    <svg
      className="mh-scene"
      viewBox={`0 0 ${SCENE_W} ${SCENE_H}`}
      xmlns="http://www.w3.org/2000/svg"
      preserveAspectRatio={fit}
      role="img"
      aria-label={`${owner.name} mahallasi, ${total} qo'shni`}
    >
      <defs>
        <linearGradient id={`${uid}-sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={pal.sky[0]} />
          <stop offset="0.24" stopColor={pal.sky[1]} />
          <stop offset="0.4" stopColor={pal.sky[2]} />
        </linearGradient>
        <radialGradient id={`${uid}-glow`} cx="0.5" cy="1" r="1">
          <stop offset="0" stopColor={mix(pal.sky[2], pal.light, 0.3)} stopOpacity="0.55" />
          <stop offset="1" stopColor={pal.sky[2]} stopOpacity="0" />
        </radialGradient>
        <BandPattern id={`${uid}-band`} pal={pal} />
        <style>{`.mh-ghost *{fill:none!important;stroke:${pal.snow};stroke-width:.9;stroke-dasharray:2.4 2.8;opacity:.5}`}</style>
      </defs>

      <rect width={SCENE_W} height={SCENE_H} fill={`url(#${uid}-sky)`} />
      {Array.from({ length: 30 }, (_, i) => (
        <circle key={i} cx={stars() * SCENE_W} cy={stars() * 132} r={0.4 + stars() * 0.8} fill={pal.snow} opacity={0.3 + stars() * 0.6} />
      ))}
      <ellipse cx={SCENE_W / 2} cy={172} rx={280} ry={84} fill={`url(#${uid}-glow)`} />

      <BackdropShapes pal={pal} />

      {/* far hill and the houses from the other mahalla */}
      <path d="M0 168Q195 158 390 168V262H0Z" fill={pal.ground[0]} />
      <HouseRow tier="far" row={rows.far} pal={pal} bandFill={bandFill} uid={uid} live={live} arriving={arriving} extra={overflow?.far} />

      <path d="M0 247Q195 239 390 247V346H0Z" fill={pal.ground[1]} />
      <Building id="bozor" total={total} pal={pal} live={live} />
      <Building id="maydon" total={total} pal={pal} live={live} />
      <HouseRow tier="mahalla" row={rows.mahalla} pal={pal} bandFill={bandFill} uid={uid} live={live} arriving={arriving} extra={overflow?.mahalla} />

      <path d="M0 333Q195 325 390 333V446H0Z" fill={pal.ground[2]} />
      <Tree x={44} y={303} pal={pal} fade={0.22} />
      <Tree x={350} y={300} pal={pal} fade={0.22} flip />
      <Building id="choyxona" total={total} pal={pal} live={live} />
      <Building id="novvoyxona" total={total} pal={pal} live={live} />
      <HouseRow tier="street" row={rows.street} pal={pal} bandFill={bandFill} uid={uid} live={live} arriving={arriving} extra={overflow?.street} />

      <path d={`M0 434Q195 426 390 434V${SCENE_H}H0Z`} fill={pal.ground[3]} />
      <HouseRow tier="nextdoor" row={rows.nextdoor} pal={pal} bandFill={bandFill} uid={uid} live={live} arriving={arriving} extra={overflow?.nextdoor} />
      <OwnerHouse owner={owner} pal={pal} bandFill={bandFill} uid={uid} live={live} />

      {live && (
        <g aria-hidden>
          {Array.from({ length: 30 }, (_, i) => (
            <circle
              key={i}
              className="mh-flake"
              cx={flakes() * SCENE_W}
              cy={0}
              r={0.7 + flakes() * 1.2}
              fill={pal.snow}
              opacity={0.45 + flakes() * 0.45}
              style={{ animationDuration: `${9 + flakes() * 9}s`, animationDelay: `${-flakes() * 18}s` }}
            />
          ))}
        </g>
      )}
    </svg>
  );
}

/** The scene with the strip that blends its snowy ground into the page below it. */
export function SceneBlock(props: Props) {
  const pal = paletteFor(props.skin);
  return (
    <div className="scene">
      <MahallaScene {...props} />
      <div className="scene-foot" style={{ background: `linear-gradient(${pal.ground[3]}, transparent)` }} />
    </div>
  );
}

/** A small picture of one skin, for the skin picker. */
export function SkinSwatch({ skin }: { skin: string }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const pal = paletteFor(skin);
  const look = { wall: pal.walls[0], roof: pal.roofs[0], door: pal.doors[0], roofType: "flat" as const, windows: 2 as const, tall: 1 };
  return (
    <svg viewBox="0 0 64 56" xmlns="http://www.w3.org/2000/svg" aria-hidden>
      <defs>
        <BandPattern id={`${uid}-band`} pal={pal} />
      </defs>
      <rect width={64} height={56} fill={pal.sky[1]} />
      <path d="M0 44Q32 40 64 44V56H0Z" fill={pal.ground[3]} />
      <House x={32} y={47} w={40} h={42} look={look} pal={pal} bandFill={pal.band === "none" ? null : `url(#${uid}-band)`} />
    </svg>
  );
}

function BandPattern({ id, pal }: { id: string; pal: Palette }) {
  const c = pal.bandColors;
  if (pal.band === "tile") {
    return (
      <pattern id={id} width={6} height={6} patternUnits="userSpaceOnUse">
        <rect width={6} height={6} fill={c[0]} />
        <path d="M3 .6L5.4 3L3 5.4L.6 3Z" fill={c[1]} />
        <circle cx={3} cy={3} r={0.8} fill={c[2]} />
      </pattern>
    );
  }
  if (pal.band === "brick") {
    return (
      <pattern id={id} width={8} height={5} patternUnits="userSpaceOnUse">
        <rect width={8} height={5} fill={c[0]} />
        <path d="M0 2.5h8M4 0v2.5M0 2.5v2.5M8 2.5v2.5" stroke={c[1]} strokeWidth={0.6} />
      </pattern>
    );
  }
  if (pal.band === "ikat") {
    return (
      <pattern id={id} width={12} height={6} patternUnits="userSpaceOnUse">
        <rect width={12} height={6} fill={c[4]} />
        <path d="M0 6L3 0L6 6Z" fill={c[0]} />
        <path d="M6 6L9 0L12 6Z" fill={c[2]} />
        <path d="M1.8 6L3 3.2L4.2 6Z" fill={c[1]} />
        <path d="M7.8 6L9 3.2L10.2 6Z" fill={c[3]} />
      </pattern>
    );
  }
  return null;
}

/** What stands on the horizon. This is the part of a skin you can recognise from far away. */
function BackdropShapes({ pal }: { pal: Palette }) {
  const far = mix(pal.hill, pal.sky[2], 0.45);
  const stone = mix(pal.walls[0], pal.haze, 0.74);
  const glaze = mix(pal.doors[0], pal.haze, 0.6);
  const hole = mix(pal.dark, pal.haze, 0.5);
  const snow = mix(pal.snow, pal.haze, 0.55);

  return (
    <g>
      <path d="M0 150Q80 116 170 140T390 126V200H0Z" fill={far} />
      {pal.backdrop === "domes" && (
        <g>
          <rect x={156} y={108} width={50} height={64} fill={stone} />
          <path d="M169 172V136a12 12 0 0 1 24 0V172Z" fill={hole} />
          <rect x={156} y={108} width={50} height={5} fill={glaze} />
          <rect x={268} y={132} width={38} height={40} fill={stone} />
          <path d="M264 132a23 30 0 0 1 46 0Z" fill={glaze} />
          <path d="M276 109a11 6 0 0 1 22 0Z" fill={snow} />
          <rect x={84} y={142} width={26} height={30} fill={stone} />
          <path d="M81 142a16 19 0 0 1 32 0Z" fill={glaze} />
        </g>
      )}
      {pal.backdrop === "fort" && (
        <g fill={stone}>
          <path d="M70 172L80 128H310L320 172Z" />
          <path d="M58 172V132a14 14 0 0 1 28 0V172Z" />
          <path d="M304 172V132a14 14 0 0 1 28 0V172Z" />
          {Array.from({ length: 12 }, (_, i) => (
            <rect key={i} x={92 + i * 18} y={123} width={9} height={6} />
          ))}
          <path d="M181 172V148a14 14 0 0 1 28 0V172Z" fill={hole} />
          <path d="M60 119a12 4 0 0 1 24 0Z" fill={snow} />
          <path d="M306 119a12 4 0 0 1 24 0Z" fill={snow} />
        </g>
      )}
      {pal.backdrop === "walls" && (
        <g fill={stone}>
          <rect x={0} y={140} width={390} height={34} />
          {Array.from({ length: 28 }, (_, i) => (
            <rect key={i} x={i * 14 + 2} y={134} width={7} height={7} />
          ))}
          {[74, 195, 316].map((x) => (
            <path key={x} d={`M${x - 15} 174V132a15 15 0 0 1 30 0V174Z`} />
          ))}
          {[74, 195, 316].map((x) => (
            <rect key={x} x={x - 15} y={138} width={30} height={4} fill={glaze} />
          ))}
        </g>
      )}
    </g>
  );
}

function Tree({ x, y, pal, fade, flip }: { x: number; y: number; pal: Palette; fade: number; flip?: boolean }) {
  const wood = mix(pal.roofs[0], pal.haze, fade);
  const snow = mix(pal.snow, pal.haze, fade);
  return (
    <g transform={`translate(${x} ${y}) scale(${flip ? -1 : 1} 1)`} fill="none" strokeLinecap="round">
      <path d="M0 0V-22M0 -12L-8 -24M0 -16L7 -27M0 -22L-3 -33M0 -22L4 -32M-8 -24L-13 -28M7 -27L12 -29" stroke={wood} strokeWidth={1.5} />
      <path d="M-8.5 -25l-4 -3M7.5 -28l4 -1.6M-3 -33.5l.5 -1M4 -32.5l.8 -1" stroke={snow} strokeWidth={1.6} />
    </g>
  );
}

function Building({ id, total, pal, live }: { id: MilestoneId; total: number; pal: Palette; live: boolean }) {
  const m = MILESTONES.find((x) => x.id === id)!;
  const s = SPOTS[id];
  const open = total >= m.at;
  return (
    <g>
      <MilestoneBuilding id={id} x={s.x} y={s.y} w={s.w} h={s.h} pal={pal} fade={s.fade} open={open} />
      {live && !open && <Chip x={s.x + s.w / 2} y={s.y - s.h - 9} text={`${Math.min(total, m.at)}/${m.at}`} pal={pal} />}
    </g>
  );
}

function Chip({ x, y, text, pal }: { x: number; y: number; text: string; pal: Palette }) {
  const w = text.length * 5.4 + 10;
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect x={-w / 2} y={-7.5} width={w} height={15} rx={7.5} fill={pal.sky[0]} opacity={0.82} />
      <text x={0} y={3.2} textAnchor="middle" fontFamily="Manrope, sans-serif" fontWeight={700} fontSize={9} fill={pal.snow}>
        {text}
      </text>
    </g>
  );
}

interface RowProps {
  tier: TierId;
  row: { shown: SceneHouse[]; more: number };
  pal: Palette;
  bandFill: string | null;
  uid: string;
  live: boolean;
  arriving?: boolean;
  extra?: number;
}

function HouseRow({ tier, row, pal, bandFill, uid, live, arriving, extra = 0 }: RowProps) {
  const spec = ROWS[tier];
  const more = row.more + extra;
  // Only the two rows nearest the owner show empty plots: that is where a new neighbour wants to be.
  const plots = tier === "nextdoor" || tier === "street" ? spec.xs.slice(row.shown.length, ROW_CAPACITY[tier]) : [];

  return (
    <g>
      {plots.map((x) => (
        <EmptyPlot key={x} x={x} y={spec.y} w={spec.w} h={spec.h} stroke={pal.snow} opacity={tier === "nextdoor" ? 0.55 : 0.3} />
      ))}
      {row.shown.map((hs, i) => {
        const x = spec.xs[i];
        const y = spec.y + (tier === "far" ? Math.round(Math.abs(x - 195) / 60) : 0);
        const look = lookFor(hs.seed, pal);
        const top = houseTop(spec.h, look);
        const r = spec.avatar;
        return (
          <g key={hs.seed} className={hs.me && arriving ? "mh-arrive" : undefined}>
            {tier === "nextdoor" && <ellipse cx={x} cy={y + 2} rx={spec.w * 0.55} ry={4} fill={pal.light} opacity={0.14} />}
            <House x={x} y={y} w={spec.w} h={spec.h} look={look} pal={pal} fade={spec.fade} bandFill={bandFill} />
            {r > 0 && !hs.anon && (
              <Avatar
                id={`${uid}-a${hs.seed}`}
                cx={x}
                cy={y - top - r - 3}
                r={r}
                name={hs.name}
                photo={live ? hs.photo : null}
                tint={mix(look.door, pal.haze, spec.fade)}
                ring={hs.me ? pal.light : mix(pal.snow, pal.haze, spec.fade)}
                letter={live && r >= 8}
                stem={3}
                glow={hs.me ? pal.light : undefined}
              />
            )}
            {live && tier === "nextdoor" && !hs.anon && (
              <text x={x} y={y + 14} textAnchor="middle" fontFamily="Manrope, sans-serif" fontWeight={700} fontSize={9.5} fill={pal.snow}>
                {hs.me ? "Siz" : shortName(hs.name)}
              </text>
            )}
          </g>
        );
      })}
      {live && more > 0 && <Chip x={spec.more[0]} y={spec.more[1]} text={`+${more}`} pal={pal} />}
    </g>
  );
}

interface AvatarProps {
  id: string;
  cx: number;
  cy: number;
  r: number;
  name: string;
  photo: string | null;
  tint: string;
  ring: string;
  letter: boolean;
  stem: number;
  glow?: string;
}

function Avatar({ id, cx, cy, r, name, photo, tint, ring, letter, stem, glow }: AvatarProps) {
  return (
    <g>
      <path d={`M${cx} ${cy + r}v${stem}`} stroke={ring} strokeWidth={1} />
      {glow && <circle cx={cx} cy={cy} r={r + 4} fill={glow} opacity={0.28} />}
      <circle cx={cx} cy={cy} r={r} fill={tint} />
      {letter && (
        <text x={cx} y={cy + r * 0.36} textAnchor="middle" fontFamily="Unbounded, sans-serif" fontWeight={800} fontSize={r} fill="#fff">
          {name.trim().slice(0, 1).toUpperCase()}
        </text>
      )}
      {photo && (
        <>
          <clipPath id={id}>
            <circle cx={cx} cy={cy} r={r} />
          </clipPath>
          <image href={photo} x={cx - r} y={cy - r} width={r * 2} height={r * 2} preserveAspectRatio="xMidYMid slice" clipPath={`url(#${id})`} />
        </>
      )}
      <circle cx={cx} cy={cy} r={r} fill="none" stroke={ring} strokeWidth={r > 9 ? 1.8 : 1.2} />
    </g>
  );
}

/** The owner's own hovli: wider than any neighbour's house, with a carved gate and lights under the eave. */
function OwnerHouse({ owner, pal, bandFill, uid, live }: { owner: Props["owner"]; pal: Palette; bandFill: string | null; uid: string; live: boolean }) {
  const { x, y, w, h } = OWNER;
  const half = w / 2;
  const wh = h * 0.63;
  const wall = mix(pal.walls[0], "#ffffff", 0.1);
  const shade = mix(pal.walls[0], "#3a2a3a", 0.3);
  const roof = pal.roofs[0];
  const door = pal.doors[0];
  const doorLine = mix(door, "#0a0e29", 0.45);
  const frame = mix(pal.snow, pal.walls[0], 0.35);
  const bulbs = [pal.light, pal.doors[Math.min(2, pal.doors.length - 1)], pal.snow, pal.doors[0]];
  const r = 15;

  return (
    <g>
      <ellipse cx={x} cy={y + 3} rx={half * 0.9} ry={6} fill={pal.light} opacity={0.2} />
      <g transform={`translate(${x} ${y})`}>
        <rect x={-half} y={-wh} width={w} height={wh} rx={1.5} fill={wall} />
        <rect x={half - 9} y={-wh} width={9} height={wh} fill={shade} opacity={0.4} />
        <rect x={-half} y={-wh} width={w} height={7} fill={bandFill ?? door} />
        {!bandFill && <path d={`M${-half} ${-wh + 3.5}h${w}`} stroke={frame} strokeWidth={1} strokeDasharray="1.5 3" />}

        {/* gate: a pale portal around two carved leaves */}
        <path d={`M-19 0V-26a19 19 0 0 1 38 0V0Z`} fill={frame} />
        <path d={`M-14.5 0V-25a14.5 14.5 0 0 1 29 0V0Z`} fill={door} />
        <path d="M0 -39.5V0" stroke={doorLine} strokeWidth={1.2} />
        <path d="M-7.2 -24l3.2 4.4l-3.2 4.4l-3.2 -4.4ZM7.2 -24l3.2 4.4l-3.2 4.4l-3.2 -4.4Z" fill="none" stroke={doorLine} strokeWidth={0.9} />
        <path d="M-11 -9h7.6v5.4H-11ZM3.4 -9H11v5.4H3.4Z" fill="none" stroke={doorLine} strokeWidth={0.9} />

        {[-half + 7, half - 21].map((wx) => (
          <g key={wx}>
            <rect x={wx} y={-36} width={14} height={15} rx={0.8} fill={pal.light} className="mh-win" />
            <path d={`M${wx + 7} -36v15M${wx} -28.5h14`} stroke={shade} strokeWidth={1} />
          </g>
        ))}

        <rect x={-half - 3} y={-wh - 7} width={w + 6} height={7} rx={1} fill={roof} />
        <rect x={-half - 4} y={-wh - 12.5} width={w + 8} height={7.5} rx={3.75} fill={pal.snow} />
        <circle cx={-22} cy={-wh - 12} r={4.4} fill={pal.snow} />
        <circle cx={30} cy={-wh - 11.6} r={3.4} fill={pal.snow} />

        {/* lights under the eave */}
        {Array.from({ length: 9 }, (_, i) => (
          <circle
            key={i}
            className={live ? "mh-bulb" : undefined}
            cx={-half + 6 + i * ((w - 12) / 8)}
            cy={-wh + 9.5 + (i % 2 ? 1.4 : 0)}
            r={1.7}
            fill={bulbs[i % bulbs.length]}
            style={live ? { animationDelay: `${(i % 4) * 0.45}s` } : undefined}
          />
        ))}
        <rect x={-half} y={-1.6} width={w} height={1.6} fill={shade} opacity={0.7} />
      </g>

      <Avatar
        id={`${uid}-owner`}
        cx={x}
        cy={y - wh - 12.5 - r - 4}
        r={r}
        name={owner.name}
        photo={live ? owner.photo : null}
        tint={door}
        ring={pal.snow}
        letter={live}
        stem={4}
      />
      {live && (
        <text x={x} y={y + 15} textAnchor="middle" fontFamily="Unbounded, sans-serif" fontWeight={800} fontSize={10} fill={pal.snow}>
          {shortName(owner.name)}
        </text>
      )}
    </g>
  );
}

/**
 * Turns per-row counts into anonymous houses for people who may see how full a mahalla is,
 * but not who lives in it. Only as many as a row can show are created; the rest go to `overflow`.
 */
export function anonymousCrowd(code: string, crowd: Record<TierId, number>): { houses: SceneHouse[]; overflow: Record<TierId, number>; count: number } {
  const houses: SceneHouse[] = [];
  const overflow = { nextdoor: 0, street: 0, mahalla: 0, far: 0 } as Record<TierId, number>;
  let count = 0;
  for (const tier of ROW_ORDER) {
    const n = crowd[tier] ?? 0;
    count += n;
    const shown = Math.min(n, ROW_CAPACITY[tier]);
    overflow[tier] = n - shown;
    for (let i = 0; i < shown; i++) houses.push({ seed: hashString(`${code}:${tier}:${i}`), name: "", photo: null, tier, anon: true });
  }
  return { houses, overflow, count };
}
