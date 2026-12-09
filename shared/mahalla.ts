// Mahalla rules shared by the server, the scene and the story card.

import type { TierId } from "./score";

/** Wish texts open for the owner once this many neighbours have moved in (the choyxona opens). */
export const WISH_UNLOCK = 3;

export function wishesLocked(neighbours: number): boolean {
  return neighbours < WISH_UNLOCK;
}

export type MilestoneId = "choyxona" | "novvoyxona" | "bozor" | "maydon";

export interface Milestone {
  id: MilestoneId;
  label: string;
  at: number; // neighbours needed
}

export const MILESTONES: Milestone[] = [
  { id: "choyxona", label: "Choyxona", at: WISH_UNLOCK },
  { id: "novvoyxona", label: "Novvoyxona", at: 7 },
  { id: "bozor", label: "Bozor", at: 15 },
  { id: "maydon", label: "Maydon", at: 30 },
];

export interface MilestoneState {
  reached: MilestoneId[];
  next: (Milestone & { left: number }) | null;
}

export function milestoneState(count: number): MilestoneState {
  const reached = MILESTONES.filter((m) => count >= m.at).map((m) => m.id);
  const next = MILESTONES.find((m) => count < m.at);
  return { reached, next: next ? { ...next, left: next.at - count } : null };
}

/** How many houses each row of the scene can show. The rest are counted as "more". */
export const ROW_CAPACITY: Record<TierId, number> = { nextdoor: 4, street: 5, mahalla: 6, far: 7 };

export const ROW_ORDER: TierId[] = ["nextdoor", "street", "mahalla", "far"];

export interface Row<T> {
  shown: T[];
  more: number;
}

/** Splits neighbours into scene rows by tier, keeping the incoming order inside each row. */
export function layout<T extends { tier: TierId }>(friends: T[]): Record<TierId, Row<T>> {
  const rows = Object.fromEntries(ROW_ORDER.map((t) => [t, { shown: [] as T[], more: 0 }])) as Record<TierId, Row<T>>;
  for (const f of friends) {
    const row = rows[f.tier];
    if (row.shown.length < ROW_CAPACITY[f.tier]) row.shown.push(f);
    else row.more++;
  }
  return rows;
}
