import { getPool, isCustom, MAX_CUSTOM, TOTAL_QUESTIONS, type MahallaQuestion } from "../shared/questions";
import { checkCustomQuestion } from "../shared/moderation";

export interface MahallaInput {
  questions: MahallaQuestion[];
  answers: number[];
}

/** Validates and normalizes a create-mahalla body. Returns {value} or {error}. */
export function parseMahallaInput(body: unknown): { value: MahallaInput } | { error: string } {
  const b = body as Partial<MahallaInput> | null;
  if (!b || !Array.isArray(b.questions) || !Array.isArray(b.answers)) return { error: "Noto'g'ri so'rov" };
  if (b.questions.length !== TOTAL_QUESTIONS || b.answers.length !== TOTAL_QUESTIONS) {
    return { error: `${TOTAL_QUESTIONS} ta savol kerak` };
  }

  const questions: MahallaQuestion[] = [];
  const seen = new Set<string>();
  let customCount = 0;

  for (let i = 0; i < b.questions.length; i++) {
    const rq = b.questions[i] as MahallaQuestion;
    const answer = b.answers[i];
    let optionCount: number;

    if (rq && isCustom(rq)) {
      customCount++;
      const err = checkCustomQuestion(rq);
      if (err) return { error: `${i + 1}-savol: ${err}` };
      const clean = { custom: true as const, q: rq.q.trim(), options: rq.options.map((o) => o.trim()) };
      questions.push(clean);
      optionCount = clean.options.length;
    } else {
      const id = (rq as { id?: string })?.id;
      const p = id ? getPool(id) : undefined;
      if (!p) return { error: `${i + 1}-savol topilmadi` };
      if (seen.has(p.id)) return { error: "Savollar takrorlanmasin" };
      seen.add(p.id);
      questions.push({ id: p.id });
      optionCount = p.options.length;
    }

    if (!Number.isInteger(answer) || answer < 0 || answer >= optionCount) {
      return { error: `${i + 1}-savolga javob bering` };
    }
  }

  if (customCount > MAX_CUSTOM) return { error: `Ko'pi bilan ${MAX_CUSTOM} ta shaxsiy savol` };
  return { value: { questions, answers: b.answers as number[] } };
}
