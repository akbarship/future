import { describe, expect, it } from "vitest";
import { MILESTONES, ROW_CAPACITY, WISH_UNLOCK, layout, milestoneState, wishesLocked } from "../shared/mahalla";
import { tierFor } from "../shared/score";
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

describe("layout", () => {
  const friend = (score10: number, i: number) => ({ score10, tier: tierFor(score10), i });

  it("puts each neighbour in the row of their tier", () => {
    const rows = layout([friend(10, 0), friend(8, 1), friend(5, 2), friend(1, 3)]);
    expect(rows.nextdoor.shown.map((f) => f.i)).toEqual([0]);
    expect(rows.street.shown.map((f) => f.i)).toEqual([1]);
    expect(rows.mahalla.shown.map((f) => f.i)).toEqual([2]);
    expect(rows.far.shown.map((f) => f.i)).toEqual([3]);
  });

  it("caps a row and counts the rest", () => {
    const many = Array.from({ length: ROW_CAPACITY.nextdoor + 5 }, (_, i) => friend(10, i));
    const rows = layout(many);
    expect(rows.nextdoor.shown).toHaveLength(ROW_CAPACITY.nextdoor);
    expect(rows.nextdoor.more).toBe(5);
    expect(rows.nextdoor.shown[0].i).toBe(0);
    expect(rows.street.more).toBe(0);
  });
});

describe("skins", () => {
  it("has a free default and paid extras", () => {
    expect(getSkin(DEFAULT_SKIN)?.price).toBe(0);
    expect(SKINS.filter((s) => s.price > 0).length).toBeGreaterThan(0);
    expect(new Set(SKINS.map((s) => s.id)).size).toBe(SKINS.length);
  });
});
