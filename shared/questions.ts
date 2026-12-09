// Question pool. Tone rules: friend-talk, short, at most one joke option per question.
// No romance-about-friends, no guilt trips, no emoji spam.

export interface PoolQuestion {
  id: string;
  q: string;
  options: string[];
}

export interface CustomQuestion {
  custom: true;
  q: string;
  options: string[];
}

// What a rocket stores per slot: a pool id or a custom question.
export type RocketQuestion = { id: string } | CustomQuestion;

// What a client sees per slot (resolved text, never the answer).
export interface ResolvedQuestion {
  idx: number;
  id: string | null; // null for custom
  q: string;
  options: string[];
}

export const TOTAL_QUESTIONS = 10;
export const MAX_CUSTOM = 3;

export const POOL: PoolQuestion[] = [
  { id: "city", q: "2027 da qayerda yashayman?", options: ["Toshkent", "Viloyatda", "Chet elda", "Har oy boshqa joyda"] },
  { id: "toy", q: "2027 da to'y?", options: ["Ha, o'zimniki", "Faqat mehmon bo'lib", "Qarindoshlardan qochaman", "2030 gacha yo'q"] },
  { id: "goal", q: "2027 dagi asosiy maqsadim?", options: ["Pul", "Sog'lik va sport", "O'qish", "Tinchlik, xolos"] },
  { id: "income", q: "Daromadim qancha o'sadi?", options: ["Shundayligicha", "2 barobar", "10 barobar", "Hozircha 0"] },
  { id: "purchase", q: "Birinchi katta xaridim?", options: ["Mashina", "Telefon", "Sayohat", "Hech narsa, yig'aman"] },
  { id: "ielts", q: "IELTS?", options: ["Allaqachon bor", "2027 da olaman", "Har yili \"shu yil\" deyman", "Kerak emas"] },
  { id: "country", q: "Birinchi boradigan davlatim?", options: ["Turkiya", "Dubay", "Koreya", "Yevropa"] },
  { id: "habit", q: "2027 da qaysi odatni tashlayman?", options: ["Kech uxlash", "Telefonga yopishish", "Kechikish", "Hech qaysini"] },
  { id: "screen", q: "Kunlik screen time'im?", options: ["2 soatgacha", "4–6 soat", "8+ soat", "Aytmayman"] },
  { id: "billion", q: "1 milliard so'm topsam nima qilaman?", options: ["Biznes", "Uy", "Sayohat", "Onamga beraman"] },
  { id: "gym", q: "Sportzal?", options: ["Har kuni", "Yanvarda 2 hafta", "Abonement olib bormayman", "Sport menga emas"] },
  { id: "business", q: "Biznes ochamanmi?", options: ["Rejam tayyor", "G'oya bor, pul yo'q", "Ishlayman, xotirjam", "Blogger bo'laman"] },
  { id: "stress", q: "Meni eng ko'p nima stressga soladi?", options: ["Pul", "Ish yoki o'qish", "\"Qachon to'y?\" savoli", "Hech narsa"] },
  { id: "nye", q: "31-dekabr kechasi qayerdaman?", options: ["Oila bilan", "Do'stlar bilan", "23:00 da uxlayman", "Shahar markazida"] },
  { id: "language", q: "Qaysi tilni o'rganaman?", options: ["Ingliz", "Koreys", "Turk", "Yangi til yo'q"] },
  { id: "app", q: "Eng ko'p ochadigan ilovam?", options: ["Instagram", "Telegram", "TikTok", "YouTube"] },
  { id: "weekend", q: "Dam olish kunim qanday o'tadi?", options: ["Uxlayman", "Do'stlar bilan", "Ishlayman", "Serial"] },
  { id: "car", q: "Qaysi mashina?", options: ["Cobalt", "Malibu", "Elektromobil", "Taksi yetadi"] },
  { id: "wake", q: "2027 da qaysi soatda turaman?", options: ["6:00", "8:00", "11:00", "Tushlikdan keyin"] },
  { id: "nickname", q: "Do'stlarim meni 2027 da qanday chaqiradi?", options: ["Boy", "Sportchi", "Sayyoh", "O'zgarmagan"] },
];

export const QUICK_START: string[] = ["city", "toy", "income", "purchase", "ielts", "country", "gym", "stress", "nye", "car"];

const byId = new Map(POOL.map((p) => [p.id, p]));

export function getPool(id: string): PoolQuestion | undefined {
  return byId.get(id);
}

export function isCustom(q: RocketQuestion): q is CustomQuestion {
  return "custom" in q && q.custom === true;
}

export function resolve(questions: RocketQuestion[], hidden: number[] = []): ResolvedQuestion[] {
  const out: ResolvedQuestion[] = [];
  questions.forEach((rq, idx) => {
    if (hidden.includes(idx)) return;
    if (isCustom(rq)) {
      out.push({ idx, id: null, q: rq.q, options: rq.options });
    } else {
      const p = byId.get(rq.id);
      if (p) out.push({ idx, id: p.id, q: p.q, options: p.options });
    }
  });
  return out;
}
