import { describe, expect, it } from "vitest";
import { rescore, scoreAttempt, tierFor, verdict } from "../shared/score";

describe("rescore", () => {
  const answers = [0, 1, 2, 3, 0, 1, 2, 3, 0, 1];
  // Right on slots 0..7, wrong on 8 and 9.
  const guesses = { 0: 0, 1: 1, 2: 2, 3: 3, 4: 0, 5: 1, 6: 2, 7: 3, 8: 3, 9: 3 };

  it("drops hidden slots from the total and moves the tier", () => {
    const [before] = rescore(answers, [{ id: 7, guesses }], []);
    expect(before).toEqual({ id: 7, correct: 8, total: 10, score10: 8, tier: "street" });
    const [after] = rescore(answers, [{ id: 7, guesses }], [8, 9]);
    expect(after).toEqual({ id: 7, correct: 8, total: 8, score10: 10, tier: "nextdoor" });
  });

  it("restores the original score when a slot is unhidden", () => {
    const [hidden] = rescore(answers, [{ id: 1, guesses }], [9]);
    const [shown] = rescore(answers, [{ id: 1, guesses }], []);
    expect(hidden.total).toBe(9);
    expect(shown.total).toBe(10);
    expect(shown.score10).toBe(8);
  });

  it("returns nothing for no attempts", () => {
    expect(rescore(answers, [], [3])).toEqual([]);
  });
});
import type { MahallaQuestion } from "../shared/questions";

describe("scoreAttempt", () => {
  const answers = [0, 1, 2, 3, 0, 1, 2, 3, 0, 1];

  it("counts correct guesses and maps to a tier", () => {
    const guesses = { 0: 0, 1: 1, 2: 2, 3: 3, 4: 0, 5: 1, 6: 2, 7: 0, 8: 1, 9: 2 };
    const r = scoreAttempt(answers, guesses);
    expect(r.correct).toBe(7);
    expect(r.total).toBe(10);
    expect(r.score10).toBe(7);
    expect(r.tier).toBe("street");
  });

  it("treats missing guesses as wrong", () => {
    const r = scoreAttempt(answers, {});
    expect(r.correct).toBe(0);
    expect(r.tier).toBe("far");
    expect(r.results[0].guess).toBe(-1);
  });

  it("skips hidden slots and normalizes to 10", () => {
    const guesses = Object.fromEntries(answers.map((a, i) => [i, a]));
    const r = scoreAttempt(answers, guesses, [8, 9]);
    expect(r.total).toBe(8);
    expect(r.correct).toBe(8);
    expect(r.score10).toBe(10);
    expect(r.results.map((x) => x.idx)).not.toContain(9);
  });
});

describe("tierFor", () => {
  it("uses inclusive lower bounds", () => {
    expect(tierFor(0)).toBe("far");
    expect(tierFor(3)).toBe("far");
    expect(tierFor(4)).toBe("mahalla");
    expect(tierFor(6)).toBe("mahalla");
    expect(tierFor(7)).toBe("street");
    expect(tierFor(8)).toBe("street");
    expect(tierFor(9)).toBe("nextdoor");
    expect(tierFor(10)).toBe("nextdoor");
  });
});

describe("verdict", () => {
  const questions: MahallaQuestion[] = [{ id: "toy" }, { id: "food" }, { custom: true, q: "Konsert?", options: ["Ha", "Yo'q"] }];
  const answers = [0, 0, 1];

  it("is empty with no friends", () => {
    expect(verdict(questions, answers, [])).toEqual([]);
  });

  it("puts surprises first and skips custom questions", () => {
    const guesses = [
      { 0: 3, 1: 0, 2: 1 },
      { 0: 3, 1: 0, 2: 1 },
      { 0: 0, 1: 1, 2: 0 },
    ];
    const v = verdict(questions, answers, guesses);
    expect(v).toHaveLength(2);
    expect(v[0].questionId).toBe("toy");
    expect(v[0].matches).toBe(false);
    expect(v[0].topGuess).toBe("Allaqachon o'tgan");
    expect(v[0].topGuessPct).toBe(67);
    expect(v[1].matches).toBe(true);
  });
});
