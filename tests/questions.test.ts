import { describe, expect, it } from "vitest";
import { DEAL, POOL, TOTAL_QUESTIONS, deal, getPool, swap } from "../shared/questions";

function seeded(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}

describe("pool", () => {
  it("has unique ids and 4 options everywhere", () => {
    expect(new Set(POOL.map((p) => p.id)).size).toBe(POOL.length);
    for (const p of POOL) {
      expect(p.options).toHaveLength(4);
      expect(new Set(p.options).size).toBe(4);
    }
  });

  it("is big enough to deal from and still swap", () => {
    expect(POOL.filter((p) => p.group === "character").length).toBeGreaterThan(DEAL.character * 3);
    expect(POOL.filter((p) => p.group === "season").length).toBeGreaterThan(DEAL.season * 3);
  });
});

describe("deal", () => {
  it("gives 10 unique questions: 7 character and 3 season", () => {
    for (let seed = 1; seed <= 50; seed++) {
      const ids = deal(seeded(seed));
      expect(ids).toHaveLength(TOTAL_QUESTIONS);
      expect(new Set(ids).size).toBe(TOTAL_QUESTIONS);
      const groups = ids.map((id) => getPool(id)!.group);
      expect(groups.filter((g) => g === "character")).toHaveLength(DEAL.character);
      expect(groups.filter((g) => g === "season")).toHaveLength(DEAL.season);
    }
  });

  it("differs between owners", () => {
    expect(deal(seeded(1))).not.toEqual(deal(seeded(2)));
  });
});

describe("swap", () => {
  it("stays in the group and never returns a used question", () => {
    const used = deal(seeded(7));
    for (let i = 0; i < 200; i++) {
      const id = swap("season", used, seeded(i + 1));
      if (id === null) break;
      expect(getPool(id)!.group).toBe("season");
      expect(used).not.toContain(id);
      used.push(id);
    }
    expect(swap("season", used)).toBeNull();
  });
});
