// Question pool. Tone rules: friend-talk, short, at most one joke option per question.
// No romance-about-friends, no guilt trips, no emoji spam. Written in first person: the owner
// answers about themself, a friend guesses what the owner picked.

export type QuestionGroup = "character" | "season";

export interface PoolQuestion {
  id: string;
  group: QuestionGroup;
  q: string;
  options: string[];
}

export interface CustomQuestion {
  custom: true;
  q: string;
  options: string[];
}

// What a mahalla stores per slot: a pool id or a custom question.
export type MahallaQuestion = { id: string } | CustomQuestion;

// What a client sees per slot (resolved text, never the answer).
export interface ResolvedQuestion {
  idx: number;
  id: string | null; // null for custom
  q: string;
  options: string[];
}

export const TOTAL_QUESTIONS = 10;
export const MAX_CUSTOM = 3;
// How many questions of each group an owner is dealt.
export const DEAL: Record<QuestionGroup, number> = { character: 7, season: 3 };

const c = (id: string, q: string, options: string[]): PoolQuestion => ({ id, group: "character", q, options });
const s = (id: string, q: string, options: string[]): PoolQuestion => ({ id, group: "season", q, options });

export const POOL: PoolQuestion[] = [
  // Who I am
  c("wake", "Ertalab qanday uyg'onaman?", ["Budilniksiz, o'zim", "Bitta budilnik yetadi", "5 ta budilnik, baribir kech", "Tushgacha uxlayman"]),
  c("late", "Uchrashuvga qachon kelaman?", ["10 daqiqa oldin", "Aniq vaqtida", "\"Yo'ldaman\", lekin hali uydaman", "Yarim soat kech"]),
  c("food", "Eng yaxshi ko'rgan ovqatim?", ["Osh", "Somsa", "Lag'mon", "Fast-fud"]),
  c("osh", "Oshda eng yaxshi ko'rganim?", ["Go'shti", "Sabzisi", "Qazisi", "Qozon tagidagi qirmochi"]),
  c("tea", "Qanday choy ichaman?", ["Ko'k choy", "Qora choy", "Limonli", "Choy emas, kofe"]),
  c("money", "Pul tushsa birinchi nima qilaman?", ["Yig'ib qo'yaman", "Mazali ovqat yeyman", "Kiyim olaman", "Bir kunda tugataman"]),
  c("reply", "Xabarga qancha vaqtda javob yozaman?", ["Darrov", "Bir soat ichida", "Ertasi kuni", "O'qiyman-u, unutaman"]),
  c("voice", "Ovozli xabarmi yoki matn?", ["Faqat matn", "Qisqa ovozli", "5 daqiqalik ovozli", "Qo'ng'iroq qilaman"]),
  c("battery", "Telefonim zaryadi odatda qancha?", ["Doim 80% dan yuqori", "50% atrofida", "Doim 10% da", "Powerbank bilan yuraman"]),
  c("anger", "Jahlim chiqsa nima qilaman?", ["Jim bo'lib qolaman", "Darrov aytaman", "Ovqat yeyman", "Uxlab olaman"]),
  c("freeday", "Bo'sh kunim qanday o'tadi?", ["Uxlayman", "Do'stlar bilan", "Uyni yig'ishtiraman", "Serial ko'raman"]),
  c("app", "Eng ko'p ochadigan ilovam?", ["Instagram", "Telegram", "TikTok", "YouTube"]),
  c("screen", "Kunlik ekran vaqtim?", ["2 soatgacha", "4–6 soat", "8 soatdan ko'p", "Aytmayman"]),
  c("music", "Yo'lda nima tinglayman?", ["O'zbek estradasi", "Xorijiy qo'shiqlar", "Podkast", "Jimlik"]),
  c("sport", "Sport bilan munosabatim?", ["Doimiy shug'ullanaman", "Dushanbadan boshlayman", "Abonement bor, o'zim yo'q", "Sport menga emas"]),
  c("football", "Futbol ko'ramanmi?", ["Har bir o'yinni", "Faqat katta o'yinlarni", "Faqat jahon chempionatini", "Qoidasini ham bilmayman"]),
  c("nerves", "Meni eng ko'p nima asabiylashtiradi?", ["Kechikadigan odamlar", "Tirbandlik", "\"Qachon to'y?\" savoli", "Sekin internet"]),
  c("bargain", "Bozorda qanday savdolashaman?", ["Oxirigacha tushiraman", "Bir marta so'rab ko'raman", "Aytgan narxiga olaman", "Bozorga bormayman"]),
  c("cook", "Oshxonada qo'limdan nima keladi?", ["Osh damlayman", "Tuxum qovuraman", "Choy damlayman", "Buyurtma beraman"]),
  c("trip", "Dam olishga qayerga borardim?", ["Tog'ga", "Dengizga", "Katta shaharga", "Uyda qolardim"]),
  c("car", "Qaysi mashina menga mos?", ["Cobalt", "Malibu", "Elektromobil", "Taksi yetadi"]),
  c("drive", "Rulda qandayman?", ["Xotirjam haydayman", "Biroz tezroq", "Haydamayman", "Navigatorsiz adashaman"]),
  c("bedtime", "Odatda soat nechada uxlayman?", ["22:00 gacha", "Yarim tunda", "Soat 2 dan keyin", "Tong otganda"]),
  c("room", "Xonam odatda qanday?", ["Tartibli", "O'rtacha", "Ijodiy tartibsizlik", "Mehmon kelsa yig'iladi"]),
  c("gift", "Menga eng yoqadigan sovg'a?", ["Pul", "Kitob", "Gadjet", "E'tibor yetadi"]),
  c("secret", "Menga sir aytsa bo'ladimi?", ["Hech kimga aytmayman", "Faqat bitta odamga aytaman", "Unutib yuboraman", "Aytmagan ma'qul"]),
  c("menu", "Menyudan ovqatni qanday tanlayman?", ["Darrov", "Uzoq o'ylayman", "Har doim bir xil narsa", "\"Menga ham shundan\" deyman"]),
  c("movie", "Kinoda qanday tomoshabinman?", ["Jim ko'raman", "Izoh berib o'tiraman", "Yarmida uxlab qolaman", "Telefonga qarab o'tiraman"]),
  c("deadline", "Ishni qachon topshiraman?", ["Muddatidan oldin", "Oxirgi kuni", "Oxirgi soatda", "Muddatni cho'zdiraman"]),
  c("english", "Ingliz tilim qanday?", ["Erkin gaplashaman", "Tushunaman, gapirolmayman", "\"Hello, how are you\"", "O'rganyapman"]),
  c("circle", "Do'stlar davrasida kimman?", ["Hazilkash", "Tinglovchi", "Tashkilotchi", "Kech keladigan"]),
  c("photo", "Suratga tushishni yaxshi ko'ramanmi?", ["Ha, har joyda", "Faqat yaxshi chiqsam", "Men suratga olaman", "Qochib yuraman"]),
  c("fasl", "Qaysi fasl meniki?", ["Bahor", "Yoz", "Kuz", "Qish"]),
  c("fear", "Nimadan qo'rqaman?", ["Balandlikdan", "Hasharotlardan", "Qorong'idan", "Imtihondan"]),
  c("unknowncall", "Notanish raqamdan qo'ng'iroq bo'lsa?", ["Darrov olaman", "Olmayman", "Keyin o'zim teraman", "Avval raqamni tekshiraman"]),
  c("plans", "Rejalarim qanday amalga oshadi?", ["Reja bo'yicha", "Oxirgi daqiqada", "Reja tuzmayman", "Reja bor, ijro yo'q"]),
  c("sweets", "Shirinlikka munosabatim?", ["Shirinliksiz kun o'tmaydi", "Ba'zan", "Yemayman", "Parhezdaman, ertadan"]),
  c("queue", "Navbatda tursam?", ["Sabr bilan kutaman", "Telefon o'ynayman", "Asabiylashaman", "Navbat bo'lsa, ketaman"]),
  c("newpeople", "Yangi tanishlar bilan qandayman?", ["Darrov chiqishib ketaman", "Avval kuzataman", "Uyalaman", "Savol bersa gapiraman"]),
  c("groupchat", "Guruh chatida kimman?", ["Eng ko'p yozadigan", "Faqat stiker tashlaydigan", "Jim o'qiydigan", "Ovozini o'chirib qo'ygan"]),
  c("mood", "Kayfiyatimni nima ko'taradi?", ["Mazali ovqat", "Musiqa", "Yaqinlar bilan suhbat", "Uyqu"]),
  c("wedding", "To'yda men qayerdaman?", ["Davra o'rtasida", "Dasturxon atrofida", "Xizmatda yuraman", "Erta ketib qolaman"]),
  c("school", "Maktabda nima menga yoqardi?", ["Matematika", "Adabiyot", "Jismoniy tarbiya", "Tanaffus"]),
  c("outfit", "Kiyim tanlashga qancha vaqt ketadi?", ["2 daqiqa", "10 daqiqa", "Yarim soat", "Kecha kiyganimni kiyaman"]),
  c("sick", "Kasal bo'lsam nima qilaman?", ["Darrov shifokorga", "Limonli choy bilan o'tkazaman", "Internetdan qidiraman", "Ishga baribir boraman"]),
  c("loan", "Qarzga pul so'rasalar?", ["Beraman", "Ozroq beraman", "Bahona topaman", "O'zim qarzdaman"]),

  // Season pack: winter and the year ahead
  s("dec31", "31-dekabr kechasi qayerdaman?", ["Oila bilan", "Do'stlar bilan", "23:00 da uxlayman", "Ishdaman"]),
  s("goal", "2027 dagi asosiy maqsadim?", ["Pul topish", "Sog'lik va sport", "O'qish", "Tinchlik, xolos"]),
  s("habit", "2027 da qaysi odatni tashlayman?", ["Kech uxlash", "Telefonga yopishish", "Kechikish", "Hech qaysini"]),
  s("purchase", "2027 dagi birinchi katta xaridim?", ["Mashina", "Telefon", "Sayohat", "Hech narsa, yig'aman"]),
  s("language", "2027 da qaysi tilni o'rganaman?", ["Ingliz", "Arab", "Koreys", "Yangi til yo'q"]),
  s("snow", "Qor yog'sa nima qilaman?", ["Qorbo'ron o'ynayman", "Suratga olaman", "Derazadan tomosha qilaman", "Uydan chiqmayman"]),
  s("coat", "Qishda qanday kiyinaman?", ["Qavat-qavat", "Yengil, sovqotmayman", "Sharfsiz chiqmayman", "Kiyinaman, baribir shamollayman"]),
  s("winterjoy", "Qishda eng yaxshi ko'rgan narsam?", ["Issiq choy", "Mastava yoki sho'rva", "Mandarin", "Issiq ko'rpa"]),
  s("ielts", "IELTS?", ["Allaqachon bor", "2027 da olaman", "Har yili \"shu yil\" deyman", "Kerak emas"]),
  s("place", "2027 da birinchi boradigan joyim?", ["Turkiya", "Dubay", "Samarqand yoki Buxoro", "Hech qayerga"]),
  s("income", "2027 da daromadim qanday o'zgaradi?", ["Shundayligicha", "2 barobar", "10 barobar", "Avval ish topay"]),
  s("toy", "2027 da to'y?", ["Ha, o'zimniki", "Faqat mehmon bo'lib", "Qarindoshlardan qochaman", "Allaqachon o'tgan"]),
  s("january", "Yanvardagi sport rejam?", ["Zalga boraman", "2 hafta boraman, xolos", "Uyda shug'ullanaman", "Bahorda boshlayman"]),
  s("year2026", "2026 men uchun qanday o'tdi?", ["Zo'r", "Yomon emas", "Og'ir, lekin o'tdi", "Eslamaganim ma'qul"]),
  s("holiday", "Qishki ta'tilni qanday o'tkazaman?", ["Uxlab", "Sayohatda", "Ishlab", "Serial ko'rib"]),
  s("business", "2027 da biznes ochamanmi?", ["Rejam tayyor", "G'oya bor, pul yo'q", "Ishlayman, xotirjam", "Blogger bo'laman"]),
];

const byId = new Map(POOL.map((p) => [p.id, p]));

export function getPool(id: string): PoolQuestion | undefined {
  return byId.get(id);
}

export function isCustom(q: MahallaQuestion): q is CustomQuestion {
  return "custom" in q && q.custom === true;
}

function shuffle<T>(arr: T[], rnd: () => number): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Deals a fresh set of pool ids: DEAL.character + DEAL.season, in mixed order. */
export function deal(rnd: () => number = Math.random): string[] {
  const pick = (group: QuestionGroup) =>
    shuffle(POOL.filter((p) => p.group === group), rnd)
      .slice(0, DEAL[group])
      .map((p) => p.id);
  return shuffle([...pick("character"), ...pick("season")], rnd);
}

/**
 * A replacement pool id for one slot: same group as `group`, not among `used`.
 * `used` should include every id the owner has seen so far, so a swap never brings a question back.
 * Returns null when the group is exhausted.
 */
export function swap(group: QuestionGroup, used: string[], rnd: () => number = Math.random): string | null {
  const free = POOL.filter((p) => p.group === group && !used.includes(p.id));
  if (free.length === 0) return null;
  return free[Math.floor(rnd() * free.length)].id;
}

export function resolve(questions: MahallaQuestion[], hidden: number[] = []): ResolvedQuestion[] {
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
