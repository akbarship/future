// Seeds fake mahallas into the LOCAL dev server through the API (x-dev-user header).
// Run with the dev server up: node scripts/seed-local.mjs [owner ids]. Never point it at production.
const BASE = "http://localhost:8788/api";
const CHAR = ["wake", "late", "food", "osh", "tea", "money", "reply"];
const SEASON = ["dec31", "goal", "habit"];

const NAMES = ["Ali", "Dilnoza", "Sardor", "Madina", "Jasur", "Nigora", "Bekzod", "Shahzoda", "Otabek", "Malika", "Aziz", "Gulnora",
  "Sherzod", "Zarina", "Doniyor", "Feruza", "Javohir", "Kamola", "Rustam", "Sevara", "Ulug'bek", "Laylo", "Bobur", "Munisa",
  "Islom", "Nilufar", "Temur", "Yulduz", "Akmal", "Dildora", "Farrux", "Mohira", "Sanjar", "Charos", "Eldor", "Robiya",
  "Abdulloh", "Oysha", "Muhammadali", "Xadicha"];
const WISHES = ["2027 da IELTS 8 bo'lsin, keyin meni ham Koreyaga olib keting", "Orzu qilgan mashinangizni olasiz, birinchi meni uchirasiz",
  "Sog'lik va omad! Osh mendan", "Yangi yilda yangi ish, katta maosh", "Hech qachon o'zgarmang, siz zo'rsiz",
  "Kitob yozasiz degan ishonchim bor", "Har kuni kulib yuring", "Toshkentda o'z uyingiz bo'lsin"];

async function call(user, method, path, body) {
  const res = await fetch(BASE + path, {
    method,
    headers: { "x-dev-user": JSON.stringify(user), ...(body ? { "content-type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(`${method} ${path} ${res.status} ${JSON.stringify(data)}`);
  return data;
}

// Scores that cover every tier: 10, 9 (nextdoor), 8, 7 (street), 6..4 (mahalla), 3..0 (far).
const SCORES = [10, 8, 5, 2, 9, 7, 6, 3, 9, 4, 8, 1, 10, 7, 5, 0, 6, 9, 4, 8, 2, 7, 5, 9, 3, 6, 8, 4, 10, 5, 7, 1, 6, 9, 3, 8, 5, 4, 7, 2];

const SIZES = [
  { owner: 1000, name: "Akbar", size: 0 },
  { owner: 1002, name: "Sabina", size: 2 },
  { owner: 1003, name: "Javlon", size: 3 },
  { owner: 1012, name: "Nodira", size: 12 },
  { owner: 1040, name: "Shoxrux", size: 40, custom: true },
  { owner: 1300, name: "Lola", size: 300 },
];

// Optional owner ids on the command line seed only those owners: node scripts/seed-local.mjs 1300
const only = process.argv.slice(2).map(Number);
let friendId = 5000;
const out = {};
for (const m of SIZES) {
  if (only.length && !only.includes(m.owner)) {
    friendId += m.size; // keep friend ids stable whichever owners are seeded
    continue;
  }
  const owner = { id: m.owner, first_name: m.name };
  await call(owner, "GET", "/me");
  const questions = [...CHAR, ...SEASON].map((id) => ({ id }));
  if (m.custom) questions[9] = { custom: true, q: "Eng yaxshi ko'rgan komandam?", options: ["Paxtakor", "Bunyodkor", "Nasaf", "Futbol ko'rmayman"] };
  const answers = questions.map((_, i) => i % 4);
  const { code } = await call(owner, "POST", "/mahalla", { questions, answers });
  out[m.size] = code;
  for (let k = 0; k < m.size; k++) {
    const friend = { id: friendId++, first_name: NAMES[k % NAMES.length] };
    await call(friend, "GET", "/me");
    const score = SCORES[k % SCORES.length];
    const guesses = {};
    answers.forEach((a, i) => (guesses[i] = i < score ? a : (a + 1) % 4));
    await call(friend, "POST", `/mahalla/${code}/attempt`, { guesses, wish: WISHES[k % WISHES.length] });
  }
  console.log(`size ${m.size}: owner ${m.owner} code ${code}`);
}
console.log(JSON.stringify(out));
