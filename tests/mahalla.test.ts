import { describe, expect, it } from "vitest";
import { MILESTONES, WISH_UNLOCK, milestoneState, wishesLocked } from "../shared/mahalla";
import { DEFAULT_SKIN, SKINS, getSkin } from "../shared/skins";

describe("milestoneState", () => {
  it("starts with nothing and points at the choyxona", () => {
    const s = milestoneState(0);
    expect(s.reached).toEqual([]);
    expect(s.next).toMatchObject({ id: "choyxona", at: 3, left: 3 });
  });

  it("opens a building exactly at its threshold", () => {
    expect(milestoneState(2).reached).toEqual([]);
    expect(milestoneState(3).reached).toEqual(["choyxona"]);
    expect(milestoneState(3).next).toMatchObject({ id: "novvoyxona", left: 4 });
    expect(milestoneState(15).reached).toEqual(["choyxona", "novvoyxona", "bozor"]);
  });

  it("has no next goal after the last one", () => {
    const last = MILESTONES[MILESTONES.length - 1];
    expect(milestoneState(last.at).next).toBeNull();
    expect(milestoneState(last.at).reached).toHaveLength(MILESTONES.length);
  });
});

describe("wishesLocked", () => {
  it("keeps wishes closed until the choyxona opens", () => {
    expect(wishesLocked(0)).toBe(true);
    expect(wishesLocked(WISH_UNLOCK - 1)).toBe(true);
    expect(wishesLocked(WISH_UNLOCK)).toBe(false);
  });
});

describe("skins", () => {
  it("has a free default and paid extras", () => {
    expect(getSkin(DEFAULT_SKIN)?.price).toBe(0);
    expect(SKINS.filter((s) => s.price > 0).length).toBeGreaterThan(0);
    expect(new Set(SKINS.map((s) => s.id)).size).toBe(SKINS.length);
  });
});
