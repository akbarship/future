// Mahalla rules shared by the server, the scene and the story card.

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
