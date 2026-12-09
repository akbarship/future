// Mahalla skins. A skin restyles the owner's whole mahalla and everyone who opens it sees it.
// Prices are in Telegram Stars. The drawing side of each skin lives in web/src/scene/palettes.ts.

export interface Skin {
  id: string;
  label: string;
  price: number; // 0 = free
}

export const DEFAULT_SKIN = "klassik";

export const SKINS: Skin[] = [
  { id: "klassik", label: "Klassik", price: 0 },
  { id: "samarqand", label: "Samarqand", price: 50 },
  { id: "buxoro", label: "Buxoro", price: 50 },
  { id: "xiva", label: "Xiva", price: 50 },
  { id: "atlas", label: "Atlas", price: 50 },
];

export function getSkin(id: string): Skin | undefined {
  return SKINS.find((s) => s.id === id);
}
