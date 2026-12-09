// The drawing side of each skin from shared/skins.ts. A skin is a palette plus two motifs:
// the band under the roofline and the frame around the town (plus a ground motif).

export type Band = "none" | "tile" | "brick" | "ikat";
/** What surrounds the town on the map, seen from above. */
export type Frame = "poplars" | "domes" | "fort" | "citywall" | "rugs";
/** Pattern on the town's ground and roads. */
export type Motif = "none" | "tilekerb" | "brick" | "sand" | "ikat";

export interface Palette {
  sky: [string, string, string]; // top, middle, horizon
  ground: [string, string, string, string]; // far, mahalla, street, front
  snow: string;
  walls: string[];
  roofs: string[];
  doors: string[];
  band: Band;
  bandColors: string[];
  light: string; // lit windows and lanterns
  dark: string; // unlit windows, recesses
  frame: Frame;
  groundMotif: Motif;
}

const NIGHT = {
  sky: ["#0a0e29", "#1a1f4f", "#3a3168"] as [string, string, string],
  ground: ["#2b3369", "#343e7a", "#414c8d", "#525fa6"] as [string, string, string, string],
  snow: "#eef2fd",
  light: "#ffc56e",
  dark: "#161b44",
};

export const PALETTES: Record<string, Palette> = {
  klassik: {
    ...NIGHT,
    walls: ["#d8b58c", "#c9a47c", "#e3c7a2", "#bf9670"],
    roofs: ["#4b3a3c", "#5c4641"],
    doors: ["#1fa9a5", "#2b7fb8", "#c8553d", "#3d9a6a"],
    band: "none",
    bandColors: [],
    frame: "poplars",
    groundMotif: "none",
  },
  samarqand: {
    ...NIGHT,
    walls: ["#ead9b8", "#dfcba6", "#f1e4c9"],
    roofs: ["#2d5f8f", "#27527c"],
    doors: ["#1c5fa8", "#16498a", "#0f8fa6"],
    band: "tile",
    bandColors: ["#1d6fb8", "#f3e9d2", "#19a8b8"],
    frame: "domes",
    groundMotif: "tilekerb",
  },
  buxoro: {
    ...NIGHT,
    sky: ["#0d0d26", "#231c45", "#4a3157"],
    walls: ["#b9794f", "#a96b45", "#c48a5d"],
    roofs: ["#5b3a2b", "#4b2f24"],
    doors: ["#6b4226", "#7a4a2a", "#3f6f73"],
    band: "brick",
    bandColors: ["#8f5535", "#d6a678"],
    frame: "fort",
    groundMotif: "brick",
  },
  xiva: {
    ...NIGHT,
    walls: ["#d9c39a", "#cdb588", "#e4d1ab"],
    roofs: ["#8a6f4d", "#7a6040"],
    doors: ["#1f8f6f", "#17a08e", "#2a6f9b"],
    band: "tile",
    bandColors: ["#17a08e", "#f1e6c8", "#1f5f9b"],
    frame: "citywall",
    groundMotif: "sand",
  },
  atlas: {
    ...NIGHT,
    sky: ["#0c0b2c", "#231a55", "#45306f"],
    walls: ["#f2ede4", "#e8e1d6"],
    roofs: ["#2b2f6e", "#3a2f7a"],
    doors: ["#d43d51", "#e9a02b", "#1fa9a5", "#6c3fb0"],
    band: "ikat",
    bandColors: ["#d43d51", "#f2c230", "#1fa9a5", "#2b2f6e", "#f2ede4"],
    frame: "rugs",
    groundMotif: "ikat",
  },
};

export function paletteFor(skin: string): Palette {
  return PALETTES[skin] ?? PALETTES.klassik;
}

// ---------- small colour and randomness helpers ----------

function parse(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Linear mix of two #rrggbb colours. t = 0 gives a, t = 1 gives b. */
export function mix(a: string, b: string, t: number): string {
  const [ar, ag, ab] = parse(a);
  const [br, bg, bb] = parse(b);
  const ch = (x: number, y: number) => Math.round(x + (y - x) * t).toString(16).padStart(2, "0");
  return `#${ch(ar, br)}${ch(ag, bg)}${ch(ab, bb)}`;
}

/** Deterministic 0..1 generator, so a neighbour's house looks the same on every visit. */
export function rng(seed: number): () => number {
  let s = (Math.abs(Math.floor(seed)) % 2147483646) + 1;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}
