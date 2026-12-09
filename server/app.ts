import { Hono } from "hono";
import { validateInitData, type TgUser } from "./auth";
import { appLink, isMember, tg } from "./telegram";
import { parseRocketInput } from "./rocketInput";
import { handleUpdate } from "./bot";
import { PRICE_ALL, PRICE_ONE } from "./config";
import { isCustom, POOL, resolve, type RocketQuestion } from "../shared/questions";
import { scoreAttempt, tierLabel, verdict } from "../shared/score";
import { checkWish } from "../shared/moderation";

export interface Env {
  DB: D1Database;
  BUCKET: R2Bucket;
  BOT_TOKEN: string;
  BOT_USERNAME: string;
  APP_SHORT_NAME: string;
  WEBHOOK_SECRET: string;
  ADMIN_IDS?: string;
  DEV_AUTH?: string; // "1" only in local dev: trusts the x-dev-user header
}

type Ctx = { Bindings: Env; Variables: { user: TgUser } };

const REPORTS_TO_HIDE = 3;
const CARD_MAX_BYTES = 2 * 1024 * 1024;

interface RocketRow {
  code: string;
  owner_tg_id: number;
  questions: string;
  answers: string;
  hidden_custom: string;
}

interface AttemptRow {
  id: number;
  friend_tg_id: number;
  guesses: string;
  correct: number;
  total: number;
  score10: number;
  tier: string;
  wish: string;
  revealed: number;
  created_at: number;
  first_name: string;
  username: string | null;
  photo_url: string | null;
}

function newCode(len = 8): string {
  const abc = "abcdefghijkmnpqrstuvwxyz23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(len));
  return [...bytes].map((b) => abc[b % abc.length]).join("");
}

async function getRocket(db: D1Database, code: string) {
  const row = await db.prepare("SELECT * FROM rockets WHERE code = ?").bind(code).first<RocketRow>();
  if (!row) return null;
  return {
    code: row.code,
    owner: row.owner_tg_id,
    questions: JSON.parse(row.questions) as RocketQuestion[],
    answers: JSON.parse(row.answers) as number[],
    hidden: JSON.parse(row.hidden_custom) as number[],
  };
}

async function pendingSponsors(env: Env, userId: number) {
  const { results } = await env.DB.prepare("SELECT channel_id, title, url FROM sponsors WHERE active = 1").all<{
    channel_id: string;
    title: string;
    url: string;
  }>();
  const checks = await Promise.all(results.map((s) => isMember(env.BOT_TOKEN, s.channel_id, userId)));
  return results.map((s, i) => ({ title: s.title, url: s.url, joined: checks[i] }));
}

export const app = new Hono<Ctx>().basePath("/api");

app.onError((err, c) => {
  console.error(err);
  return c.json({ error: "Xatolik yuz berdi" }, 500);
});

// ---------- Public, unauthenticated ----------

app.post("/bot", async (c) => {
  if (c.req.header("x-telegram-bot-api-secret-token") !== c.env.WEBHOOK_SECRET) return c.text("forbidden", 403);
  const update = await c.req.json();
  c.executionCtx.waitUntil(handleUpdate(c.env, update as Parameters<typeof handleUpdate>[1]).catch((e) => console.error("bot", e)));
  return c.text("ok");
});

app.get("/card/:id", async (c) => {
  const id = c.req.param("id");
  if (!/^[a-z0-9]{16}\.png$/.test(id)) return c.text("not found", 404);
  const obj = await c.env.BUCKET.get(`cards/${id}`);
  if (!obj) return c.text("not found", 404);
  return new Response(obj.body, {
    headers: { "content-type": "image/png", "cache-control": "public, max-age=31536000, immutable" },
  });
});

// One-time setup: open /api/admin/setup?key=<WEBHOOK_SECRET> after deploy.
app.get("/admin/setup", async (c) => {
  if (c.req.query("key") !== c.env.WEBHOOK_SECRET) return c.text("forbidden", 403);
  const origin = new URL(c.req.url).origin;
  await tg(c.env.BOT_TOKEN, "setWebhook", {
    url: `${origin}/api/bot`,
    secret_token: c.env.WEBHOOK_SECRET,
    allowed_updates: ["message", "pre_checkout_query"],
  });
  await tg(c.env.BOT_TOKEN, "setMyCommands", { commands: [{ command: "start", description: "Raketani ochish" }] });
  await tg(c.env.BOT_TOKEN, "setChatMenuButton", {
    menu_button: { type: "web_app", text: "🚀 Kelajagim", web_app: { url: origin } },
  });
  return c.json({ ok: true, webhook: `${origin}/api/bot` });
});

// Owner-answer distribution per pool question. Data source for the "Statistika" reels.
app.get("/admin/stats", async (c) => {
  if (c.req.query("key") !== c.env.WEBHOOK_SECRET) return c.text("forbidden", 403);
  const { results } = await c.env.DB.prepare("SELECT questions, answers FROM rockets").all<{ questions: string; answers: string }>();
  const counts: Record<string, number[]> = Object.fromEntries(POOL.map((p) => [p.id, new Array(p.options.length).fill(0)]));
  for (const r of results) {
    const qs = JSON.parse(r.questions) as RocketQuestion[];
    const as = JSON.parse(r.answers) as number[];
    qs.forEach((q, i) => {
      if (!isCustom(q) && counts[q.id]) counts[q.id][as[i]]++;
    });
  }
  const users = await c.env.DB.prepare("SELECT COUNT(*) AS n FROM users").first<{ n: number }>();
  const attempts = await c.env.DB.prepare("SELECT COUNT(*) AS n FROM attempts").first<{ n: number }>();
  return c.json({
    users: users?.n ?? 0,
    rockets: results.length,
    attempts: attempts?.n ?? 0,
    questions: POOL.map((p) => {
      const n = counts[p.id].reduce((a, b) => a + b, 0);
      return {
        id: p.id,
        q: p.q,
        answered: n,
        options: p.options.map((o, i) => ({ o, pct: n ? Math.round((counts[p.id][i] / n) * 100) : 0 })),
      };
    }),
  });
});

// ---------- Authenticated (Telegram initData) ----------

app.use("*", async (c, next) => {
  let user: TgUser | null = null;
  if (c.env.DEV_AUTH === "1" && c.req.header("x-dev-user")) {
    user = JSON.parse(c.req.header("x-dev-user")!) as TgUser;
  } else {
    const data = await validateInitData(c.req.header("x-init-data") ?? "", c.env.BOT_TOKEN);
    user = data?.user ?? null;
  }
  if (!user) return c.json({ error: "Telegram orqali oching" }, 401);
  await c.env.DB.prepare(
    `INSERT INTO users (tg_id, first_name, username, photo_url) VALUES (?, ?, ?, ?)
     ON CONFLICT(tg_id) DO UPDATE SET first_name = excluded.first_name, username = excluded.username, photo_url = excluded.photo_url`,
  )
    .bind(user.id, user.first_name || "Do'st", user.username ?? null, user.photo_url ?? null)
    .run();
  c.set("user", user);
  await next();
});

app.get("/me", async (c) => {
  const user = c.get("user");
  const row = await c.env.DB.prepare("SELECT code FROM rockets WHERE owner_tg_id = ?").bind(user.id).first<{ code: string }>();
  return c.json({
    user,
    rocketCode: row?.code ?? null,
    rocketLink: row ? appLink(c.env.BOT_USERNAME, c.env.APP_SHORT_NAME, `r_${row.code}`) : null,
  });
});

app.post("/rocket", async (c) => {
  const user = c.get("user");
  const parsed = parseRocketInput(await c.req.json().catch(() => null));
  if ("error" in parsed) return c.json({ error: parsed.error }, 400);
  const { questions, answers } = parsed.value;

  const existing = await c.env.DB.prepare("SELECT code FROM rockets WHERE owner_tg_id = ?").bind(user.id).first<{ code: string }>();
  if (existing) {
    const played = await c.env.DB.prepare("SELECT COUNT(*) AS n FROM attempts WHERE rocket_code = ?")
      .bind(existing.code)
      .first<{ n: number }>();
    if ((played?.n ?? 0) > 0) return c.json({ error: "Do'stlaringiz allaqachon o'ynagan, savollarni o'zgartirib bo'lmaydi" }, 409);
    await c.env.DB.prepare("UPDATE rockets SET questions = ?, answers = ?, hidden_custom = '[]' WHERE code = ?")
      .bind(JSON.stringify(questions), JSON.stringify(answers), existing.code)
      .run();
    return c.json({ code: existing.code, link: appLink(c.env.BOT_USERNAME, c.env.APP_SHORT_NAME, `r_${existing.code}`) });
  }

  const code = newCode();
  await c.env.DB.prepare("INSERT INTO rockets (code, owner_tg_id, questions, answers) VALUES (?, ?, ?, ?)")
    .bind(code, user.id, JSON.stringify(questions), JSON.stringify(answers))
    .run();
  return c.json({ code, link: appLink(c.env.BOT_USERNAME, c.env.APP_SHORT_NAME, `r_${code}`) });
});

// Friend view: owner info + questions, never answers (unless this friend already played).
app.get("/rocket/:code", async (c) => {
  const user = c.get("user");
  const rocket = await getRocket(c.env.DB, c.req.param("code"));
  if (!rocket) return c.json({ error: "Raketa topilmadi" }, 404);
  const owner = await c.env.DB.prepare("SELECT first_name, photo_url FROM users WHERE tg_id = ?")
    .bind(rocket.owner)
    .first<{ first_name: string; photo_url: string | null }>();
  const mine = await c.env.DB.prepare("SELECT guesses FROM attempts WHERE rocket_code = ? AND friend_tg_id = ?")
    .bind(rocket.code, user.id)
    .first<{ guesses: string }>();

  const questions = resolve(rocket.questions, rocket.hidden);
  const base = {
    code: rocket.code,
    owner: { name: owner?.first_name ?? "Do'st", photo: owner?.photo_url ?? null },
    isOwner: rocket.owner === user.id,
    questions,
  };
  if (!mine) return c.json({ ...base, result: null });
  const result = scoreAttempt(rocket.answers, JSON.parse(mine.guesses), rocket.hidden);
  return c.json({ ...base, result: { ...result, tierLabel: tierLabel(result.tier), rank: await rankOf(c.env.DB, rocket.code, result.score10) } });
});

async function rankOf(db: D1Database, code: string, score10: number): Promise<number> {
  const r = await db.prepare("SELECT COUNT(*) AS n FROM attempts WHERE rocket_code = ? AND score10 > ?").bind(code, score10).first<{ n: number }>();
  return (r?.n ?? 0) + 1;
}

app.get("/gate", async (c) => {
  const sponsors = await pendingSponsors(c.env, c.get("user").id);
  return c.json({ sponsors, ok: sponsors.every((s) => s.joined) });
});

app.post("/rocket/:code/attempt", async (c) => {
  const user = c.get("user");
  const rocket = await getRocket(c.env.DB, c.req.param("code"));
  if (!rocket) return c.json({ error: "Raketa topilmadi" }, 404);
  if (rocket.owner === user.id) return c.json({ error: "O'z raketangizga o'ynab bo'lmaydi" }, 400);

  const body = (await c.req.json().catch(() => null)) as { guesses?: Record<string, number>; wish?: string } | null;
  if (!body?.guesses || typeof body.guesses !== "object") return c.json({ error: "Noto'g'ri so'rov" }, 400);
  const wishErr = checkWish(body.wish ?? "");
  if (wishErr) return c.json({ error: wishErr }, 400);

  const sponsors = await pendingSponsors(c.env, user.id);
  if (!sponsors.every((s) => s.joined)) return c.json({ error: "Avval kanallarga obuna bo'ling", gate: sponsors }, 403);

  const guesses: Record<number, number> = {};
  for (const [k, v] of Object.entries(body.guesses)) {
    const idx = Number(k);
    if (Number.isInteger(idx) && Number.isInteger(v)) guesses[idx] = v;
  }
  const result = scoreAttempt(rocket.answers, guesses, rocket.hidden);

  const ins = await c.env.DB.prepare(
    `INSERT INTO attempts (rocket_code, friend_tg_id, guesses, correct, total, score10, tier, wish)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(rocket_code, friend_tg_id) DO NOTHING`,
  )
    .bind(rocket.code, user.id, JSON.stringify(guesses), result.correct, result.total, result.score10, result.tier, body.wish!.trim())
    .run();
  if (!ins.meta.changes) return c.json({ error: "Siz allaqachon o'ynagansiz" }, 409);

  const rank = await rankOf(c.env.DB, rocket.code, result.score10);
  c.executionCtx.waitUntil(
    tg(c.env.BOT_TOKEN, "sendMessage", {
      chat_id: rocket.owner,
      text: `🚀 ${user.first_name} sizni ${result.score10}/10 bildi. Joyi: ${tierLabel(result.tier)}.\nYangi tilak ham bor 👀`,
      reply_markup: { inline_keyboard: [[{ text: "Raketamni ko'rish", url: appLink(c.env.BOT_USERNAME, c.env.APP_SHORT_NAME, "me") }]] },
    }).catch((e) => console.error("push", e)),
  );

  return c.json({ ...result, tierLabel: tierLabel(result.tier), rank });
});

app.post("/rocket/:code/report", async (c) => {
  const user = c.get("user");
  const rocket = await getRocket(c.env.DB, c.req.param("code"));
  if (!rocket) return c.json({ error: "Raketa topilmadi" }, 404);
  const { idx } = ((await c.req.json().catch(() => ({}))) ?? {}) as { idx?: number };
  if (!Number.isInteger(idx) || !rocket.questions[idx!] || !isCustom(rocket.questions[idx!])) {
    return c.json({ error: "Faqat shaxsiy savolga shikoyat qilish mumkin" }, 400);
  }
  await c.env.DB.prepare("INSERT OR IGNORE INTO reports (rocket_code, question_idx, reporter_tg_id) VALUES (?, ?, ?)")
    .bind(rocket.code, idx, user.id)
    .run();
  const r = await c.env.DB.prepare("SELECT COUNT(*) AS n FROM reports WHERE rocket_code = ? AND question_idx = ?")
    .bind(rocket.code, idx)
    .first<{ n: number }>();
  if ((r?.n ?? 0) >= REPORTS_TO_HIDE && !rocket.hidden.includes(idx!)) {
    await c.env.DB.prepare("UPDATE rockets SET hidden_custom = ? WHERE code = ?")
      .bind(JSON.stringify([...rocket.hidden, idx]), rocket.code)
      .run();
  }
  return c.json({ ok: true });
});

// Owner dashboard: friends (named), wishes (author masked unless paid), Bashorat opa verdict.
app.get("/me/rocket", async (c) => {
  const user = c.get("user");
  const row = await c.env.DB.prepare("SELECT code FROM rockets WHERE owner_tg_id = ?").bind(user.id).first<{ code: string }>();
  if (!row) return c.json({ rocket: null });
  const rocket = (await getRocket(c.env.DB, row.code))!;
  const { results } = await c.env.DB.prepare(
    `SELECT a.*, u.first_name, u.username, u.photo_url FROM attempts a JOIN users u ON u.tg_id = a.friend_tg_id
     WHERE a.rocket_code = ? ORDER BY a.score10 DESC, a.created_at ASC`,
  )
    .bind(rocket.code)
    .all<AttemptRow>();

  const friends = results.map((a) => ({ name: a.first_name, photo: a.photo_url, score10: a.score10, tier: a.tier }));
  const wishes = [...results]
    .sort((a, b) => b.created_at - a.created_at)
    .map((a) => ({ id: a.id, text: a.wish, author: a.revealed ? a.first_name : null }));

  return c.json({
    rocket: {
      code: rocket.code,
      link: appLink(c.env.BOT_USERNAME, c.env.APP_SHORT_NAME, `r_${rocket.code}`),
      questionCount: resolve(rocket.questions, rocket.hidden).length,
    },
    friends,
    wishes,
    verdict: verdict(rocket.questions, rocket.answers, results.map((a) => JSON.parse(a.guesses))),
    prices: { one: PRICE_ONE, all: PRICE_ALL },
  });
});

app.post("/reveal", async (c) => {
  const user = c.get("user");
  const { target } = ((await c.req.json().catch(() => ({}))) ?? {}) as { target?: number | "all" };
  const row = await c.env.DB.prepare("SELECT code FROM rockets WHERE owner_tg_id = ?").bind(user.id).first<{ code: string }>();
  if (!row) return c.json({ error: "Raketa topilmadi" }, 404);

  let payload: string;
  let stars: number;
  let title: string;
  if (target === "all") {
    payload = `all:${row.code}`;
    stars = PRICE_ALL;
    title = "Barcha tilak mualliflari";
  } else if (Number.isInteger(target)) {
    const a = await c.env.DB.prepare("SELECT id FROM attempts WHERE id = ? AND rocket_code = ?").bind(target, row.code).first();
    if (!a) return c.json({ error: "Tilak topilmadi" }, 404);
    payload = `one:${target}`;
    stars = PRICE_ONE;
    title = "Tilak muallifi";
  } else {
    return c.json({ error: "Noto'g'ri so'rov" }, 400);
  }

  const link = await tg<string>(c.env.BOT_TOKEN, "createInvoiceLink", {
    title,
    description: "Kim yozganini bilib oling",
    payload: `${payload}:${user.id}`,
    currency: "XTR",
    prices: [{ label: title, amount: stars }],
  });
  return c.json({ link });
});

app.post("/card", async (c) => {
  if (c.req.header("content-type") !== "image/png") return c.json({ error: "PNG kerak" }, 400);
  const buf = await c.req.arrayBuffer();
  if (buf.byteLength === 0 || buf.byteLength > CARD_MAX_BYTES) return c.json({ error: "Rasm hajmi noto'g'ri" }, 400);
  const id = `${newCode(16)}.png`;
  await c.env.BUCKET.put(`cards/${id}`, buf, { httpMetadata: { contentType: "image/png" } });
  return c.json({ url: `${new URL(c.req.url).origin}/api/card/${id}` });
});
