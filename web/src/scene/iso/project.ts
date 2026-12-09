// Isometric projection. Tiles are 2:1 diamonds; x runs to the lower right, y to the lower left,
// z straight up. Heights are in scene units (a tile is TW wide).

export const TW = 40;
export const TH = TW / 2;

export function P(x: number, y: number, z = 0): [number, number] {
  return [((x - y) * TW) / 2, ((x + y) * TH) / 2 - z];
}
