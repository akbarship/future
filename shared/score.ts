import { getPool, isCustom, type MahallaQuestion } from "./questions";

// How close a neighbour lives to the owner, from their score.
export type TierId = "nextdoor" | "street" | "mahalla" | "far";

export interface Tier {
  id: TierId;
  label: string;
  min: number; // inclusive, on a 0–10 scale
}

export const TIERS: Tier[] = [
  { id: "nextdoor", label: "Devor-darmiyon qo'shni", min: 9 },
  { id: "street", label: "Ko'chadosh", min: 7 },
  { id: "mahalla", label: "Mahalladosh", min: 4 },
  { id: "far", label: "Narigi mahalladan", min: 0 },
];

export interface QuestionResult {
  idx: number;
  guess: number;
  answer: number;
  correct: boolean;
}

export interface ScoreResult {
  correct: number;
  total: number;
  score10: number; // normalized 0–10, rounded
  tier: TierId;
  results: QuestionResult[];
}

/** Scores guesses against answers, skipping hidden question slots. */
export function scoreAttempt(answers: number[], guesses: Record<number, number>, hidden: number[] = []): ScoreResult {
  const results: QuestionResult[] = [];
  answers.forEach((answer, idx) => {
    if (hidden.includes(idx)) return;
    const guess = guesses[idx] ?? -1;
    results.push({ idx, guess, answer, correct: guess === answer });
  });
  const correct = results.filter((r) => r.correct).length;
  const total = results.length;
  const score10 = total === 0 ? 0 : Math.round((correct / total) * 10);
  return { correct, total, score10, tier: tierFor(score10), results };
}

export interface Rescored {
  id: number;
  correct: number;
  total: number;
  score10: number;
  tier: TierId;
}

/** Recomputes stored scores for a mahalla's attempts after its hidden slots change. */
export function rescore(answers: number[], attempts: { id: number; guesses: Record<number, number> }[], hidden: number[]): Rescored[] {
  return attempts.map((a) => {
    const { correct, total, score10, tier } = scoreAttempt(answers, a.guesses, hidden);
    return { id: a.id, correct, total, score10, tier };
  });
}

export function tierFor(score10: number): TierId {
  return (TIERS.find((t) => score10 >= t.min) ?? TIERS[TIERS.length - 1]).id;
}

export function tierLabel(id: TierId): string {
  return TIERS.find((t) => t.id === id)!.label;
}

export interface VerdictLine {
  questionId: string;
  q: string;
  ownerAnswer: string;
  topGuess: string;
  topGuessPct: number; // share of friends who picked topGuess
  matches: boolean; // friends' majority equals the owner's answer
}

/**
 * Neighbours' opinion: for each pool question, what most friends guessed vs the owner's answer.
 * Custom questions are excluded. Sorted with the biggest surprises first.
 */
export function verdict(questions: MahallaQuestion[], answers: number[], allGuesses: Record<number, number>[]): VerdictLine[] {
  if (allGuesses.length === 0) return [];
  const lines: VerdictLine[] = [];
  questions.forEach((rq, idx) => {
    if (isCustom(rq)) return;
    const p = getPool(rq.id);
    if (!p) return;
    const counts = new Array(p.options.length).fill(0);
    let n = 0;
    for (const g of allGuesses) {
      const v = g[idx];
      if (v !== undefined && v >= 0 && v < counts.length) {
        counts[v]++;
        n++;
      }
    }
    if (n === 0) return;
    const top = counts.indexOf(Math.max(...counts));
    lines.push({
      questionId: p.id,
      q: p.q,
      ownerAnswer: p.options[answers[idx]],
      topGuess: p.options[top],
      topGuessPct: Math.round((counts[top] / n) * 100),
      matches: top === answers[idx],
    });
  });
  // Surprises (friends wrong but confident) first, then strongest agreement.
  return lines.sort((a, b) => Number(a.matches) - Number(b.matches) || b.topGuessPct - a.topGuessPct);
}
