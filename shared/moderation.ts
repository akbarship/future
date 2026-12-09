// Checks for owner-written (custom) questions. Runs on client for fast feedback and on server as the real gate.

export const LIMITS = {
  questionMax: 80,
  optionMax: 30,
  optionsMin: 2,
  optionsMax: 4,
  wishMax: 200,
};

// Stems matched anywhere in a normalized word (uz/ru, Latin and Cyrillic).
const BAD_STEMS = [
  "хуй", "хуе", "пизд", "бля", "ебан", "ёб", "сука", "мудак", "пидор", "залуп", "шлюх",
  "huy", "xuy", "pizd", "blya", "pidor", "zalup", "shlyuh",
  "jalab", "qotaq", "qo'taq", "dalbayob", "onangni", "sikay", "sikaman", "sikdim",
];

const LINK_RE = /(https?:\/\/|www\.|t\.me\/|\b[a-z0-9-]+\.(uz|ru|com|me|org|net|io)\b)/i;
const MENTION_RE = /@[a-z0-9_]{3,}/i;
// +998..., 9+ digits in a row, or the local "90 123 45 67" shape. Money like "1 000 000" must pass.
const PHONE_RE = /(\+\s?\d{3}|\d{9,}|\b\d{2}[\s-]?\d{3}[\s-]\d{2}[\s-]\d{2}\b)/;

function normalize(s: string): string {
  return s
    .toLowerCase()
    .replace(/[`‘’ʻʼ]/g, "'")
    .replace(/0/g, "o")
    .replace(/1/g, "i")
    .replace(/3/g, "e")
    .replace(/@/g, "a");
}

/** Returns a user-facing reason (Uzbek) if the text is not allowed, else null. */
export function checkText(text: string): string | null {
  if (LINK_RE.test(text)) return "Havola qo'shib bo'lmaydi";
  if (MENTION_RE.test(text)) return "@username yozib bo'lmaydi";
  if (PHONE_RE.test(text)) return "Telefon raqam yozib bo'lmaydi";
  const n = normalize(text);
  if (BAD_STEMS.some((s) => n.includes(s))) return "So'kinish mumkin emas";
  return null;
}

export interface CustomInput {
  q: string;
  options: string[];
}

/** Validates one custom question. Returns an error string or null. */
export function checkCustomQuestion(input: CustomInput): string | null {
  const q = (input.q ?? "").trim();
  if (!q) return "Savol bo'sh";
  if (q.length > LIMITS.questionMax) return `Savol ${LIMITS.questionMax} belgidan oshmasin`;
  const opts = (input.options ?? []).map((o) => (o ?? "").trim());
  if (opts.length < LIMITS.optionsMin || opts.length > LIMITS.optionsMax) {
    return `${LIMITS.optionsMin}–${LIMITS.optionsMax} ta variant kerak`;
  }
  if (opts.some((o) => !o)) return "Variant bo'sh";
  if (opts.some((o) => o.length > LIMITS.optionMax)) return `Variant ${LIMITS.optionMax} belgidan oshmasin`;
  if (new Set(opts.map((o) => o.toLowerCase())).size !== opts.length) return "Variantlar takrorlanmasin";
  for (const t of [q, ...opts]) {
    const bad = checkText(t);
    if (bad) return bad;
  }
  return null;
}

/** Validates a wish. Returns an error string or null. */
export function checkWish(wish: string): string | null {
  const w = (wish ?? "").trim();
  if (!w) return "Tilak bo'sh";
  if (w.length > LIMITS.wishMax) return `Tilak ${LIMITS.wishMax} belgidan oshmasin`;
  return checkText(w);
}
