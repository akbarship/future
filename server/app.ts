import { Hono } from "hono";
import { validateInitData, type TgUser } from "./auth";
import { appLink, isMember, tg } from "./telegram";
import { parseMahallaInput } from "./mahallaInput";
import { handleUpdate } from "./bot";
import { admin } from "./admin";
import { BANNED_ERROR, isAdmin, isBanned } from "./access";
import { questionStats, setQuestionHidden, slotOf } from "./db";
import { APP_NAME } from "../shared/brand";
import { isCustom, resolve, type MahallaQuestion } from "../shared/questions";
import { scoreAttempt, tierLabel, verdict, TIERS, type TierId } from "../shared/score";
import { milestoneState, wishesLocked, WISH_UNLOCK } from "../shared/mahalla";
import { slotsOf } from "../shared/town";
import { DEFAULT_SKIN, getSkin, SKINS } from "../shared/skins";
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

export type Ctx = { Bindings: Env; Variables: { user: TgUser } };

const REPORTS_TO_HIDE = 3;
const CARD_MAX_BYTES = 2 * 1024 * 1024;

interface MahallaRow {
  code: string;
  owner_tg_id: number;
  questions: string;
  answers: string;
  hidden_custom: string;
  skin: string;
}

interface AttemptRow {
  id: number;
  friend_tg_id: number;
  guesses: string;
  correct: number;
  total: number;
  score10: number;
  tier: TierId;
  wish: string;
  wish_hidden: number;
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

function mahallaLink(env: Env, code: string): string {
  return appLink(env.BOT_USERNAME, env.APP_SHORT_NAME, `m_${code}`);
}

async function getMahalla(db: D1Database, code: string) {
  const row = await db.prepare("SELECT * FROM mahallas WHERE code = ?").bind(code).first<MahallaRow>();
  if (!row) return null;
  return {
    code: row.code,
    owner: row.owner_tg_id,
    questions: JSON.parse(row.questions) as MahallaQuestion[],
    answers: JSON.parse(row.answers) as number[],
    hidden: JSON.parse(row.hidden_custom) as number[],
    skin: getSkin(row.skin) ? row.skin : DEFAULT_SKIN,
  };
}

/** Full write of the user's Telegram profile. Runs once per app open, from /me. */
function upsertUser(db: D1Database, user: TgUser) {
  return db
    .prepare(
      `INSERT INTO users (tg_id, first_name, username, photo_url) VALUES (?, ?, ?, ?)
       ON CONFLICT(tg_id) DO UPDATE SET first_name = excluded.first_name, username = excluded.username, photo_url = excluded.photo_url`,
    )
    .bind(user.id, user.first_name || "Do'st", user.username ?? null, user.photo_url ?? null)
    .run();
}

/** Safety net before rows that reference users: the app calls /me first, but a request may arrive without it. */
function ensureUser(db: D1Database, user: TgUser) {
  return db
    .prepare("INSERT OR IGNORE INTO users (tg_id, first_name, username, photo_url) VALUES (?, ?, ?, ?)")
    .bind(user.id, user.first_name || "Do'st", user.username ?? null, user.photo_url ?? null)
    .run();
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

/** How many neighbours live in each row. Safe to show to anyone: no names. */
async function crowdOf(db: D1Database, code: string): Promise<Record<TierId, number>> {
  const { results } = await db
    .prepare("SELECT tier, COUNT(*) AS n FROM attempts WHERE mahalla_code = ? GROUP BY tier")
    .bind(code)
    .all<{ tier: TierId; n: number }>();
  const crowd = Object.fromEntries(TIERS.map((t) => [t.id, 0])) as Record<TierId, number>;
  for (const r of results) if (r.tier in crowd) crowd[r.tier] = r.n;
  return crowd;
}

async function rankOf(db: D1Database, code: string, score10: number): Promise<number> {
  const r = await db.prepare("SELECT COUNT(*) AS n FROM attempts WHERE mahalla_code = ? AND score10 > ?").bind(code, score10).first<{ n: number }>();
  return (r?.n ?? 0) + 1;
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
  await tg(c.env.BOT_TOKEN, "setMyCommands", { commands: [{ command: "start", description: "Mahallani ochish" }] });
  await tg(c.env.BOT_TOKEN, "setChatMenuButton", {
    menu_button: { type: "web_app", text: APP_NAME, web_app: { url: origin } },
  });
  return c.json({ ok: true, webhook: `${origin}/api/bot` });
});

// Owner-answer distribution per pool question. Data source for the "Statistika" reels.
app.get("/admin/stats", async (c) => {
  if (c.req.query("key") !== c.env.WEBHOOK_SECRET) return c.text("forbidden", 403);
  return c.json(await questionStats(c.env.DB));
});

// ---------- Authenticated (Telegram initData) ----------

// Checks who is calling. It does not write: the profile is saved in /me, once per app open.
app.use("*", async (c, next) => {
  let user: TgUser | null = null;
  if (c.env.DEV_AUTH === "1" && c.req.header("x-dev-user")) {
    user = JSON.parse(c.req.header("x-dev-user")!) as TgUser;
  } else {
    const data = await validateInitData(c.req.header("x-init-data") ?? "", c.env.BOT_TOKEN);
    user = data?.user ?? null;
  }
  if (!user) return c.json({ error: "Telegram orqali oching" }, 401);
  c.set("user", user);
  await next();
});

// Admin panel API: its own guard checks ADMIN_IDS on top of the auth above.
app.route("/admin", admin);

app.get("/me", async (c) => {
  const user = c.get("user");
  await upsertUser(c.env.DB, user);
  const row = await c.env.DB.prepare("SELECT code FROM mahallas WHERE owner_tg_id = ?").bind(user.id).first<{ code: string }>();
  return c.json({
    user,
    mahallaCode: row?.code ?? null,
    mahallaLink: row ? mahallaLink(c.env, row.code) : null,
    isAdmin: isAdmin(c.env, user.id),
  });
});

// Creates the owner's mahalla, or replaces its questions while nobody has moved in yet.
app.post("/mahalla", async (c) => {
  const user = c.get("user");
  if (await isBanned(c.env.DB, user.id)) return c.json({ error: BANNED_ERROR }, 403);
  const parsed = parseMahallaInput(await c.req.json().catch(() => null));
  if ("error" in parsed) return c.json({ error: parsed.error }, 400);
  const { questions, answers } = parsed.value;

  const existing = await c.env.DB.prepare("SELECT code FROM mahallas WHERE owner_tg_id = ?").bind(user.id).first<{ code: string }>();
  if (existing) {
    const played = await c.env.DB.prepare("SELECT COUNT(*) AS n FROM attempts WHERE mahalla_code = ?")
      .bind(existing.code)
      .first<{ n: number }>();
    if ((played?.n ?? 0) > 0) return c.json({ error: "Qo'shnilar ko'chib kelgan, savollarni o'zgartirib bo'lmaydi" }, 409);
    await c.env.DB.prepare("UPDATE mahallas SET questions = ?, answers = ?, hidden_custom = '[]' WHERE code = ?")
      .bind(JSON.stringify(questions), JSON.stringify(answers), existing.code)
      .run();
    return c.json({ code: existing.code, link: mahallaLink(c.env, existing.code) });
  }

  await ensureUser(c.env.DB, user);
  const code = newCode();
  await c.env.DB.prepare("INSERT INTO mahallas (code, owner_tg_id, questions, answers) VALUES (?, ?, ?, ?)")
    .bind(code, user.id, JSON.stringify(questions), JSON.stringify(answers))
    .run();
  return c.json({ code, link: mahallaLink(c.env, code) });
});

// Friend view: owner info + questions, never answers (unless this friend already played).
app.get("/mahalla/:code", async (c) => {
  const user = c.get("user");
  const mahalla = await getMahalla(c.env.DB, c.req.param("code"));
  if (!mahalla) return c.json({ error: "Mahalla topilmadi" }, 404);
  const owner = await c.env.DB.prepare("SELECT first_name, photo_url FROM users WHERE tg_id = ?")
    .bind(mahalla.owner)
    .first<{ first_name: string; photo_url: string | null }>();
  const mine = await c.env.DB.prepare("SELECT id, guesses FROM attempts WHERE mahalla_code = ? AND friend_tg_id = ?")
    .bind(mahalla.code, user.id)
    .first<{ id: number; guesses: string }>();

  const base = {
    code: mahalla.code,
    owner: { name: owner?.first_name ?? "Do'st", photo: owner?.photo_url ?? null },
    isOwner: mahalla.owner === user.id,
    questions: resolve(mahalla.questions, mahalla.hidden),
    skin: mahalla.skin,
    crowd: await crowdOf(c.env.DB, mahalla.code),
  };
  if (!mine) return c.json({ ...base, result: null });
  const result = scoreAttempt(mahalla.answers, JSON.parse(mine.guesses), mahalla.hidden);
  const [rank, slot] = await Promise.all([rankOf(c.env.DB, mahalla.code, result.score10), slotOf(c.env.DB, mahalla.code, result.tier, mine.id)]);
  return c.json({ ...base, result: { ...result, tierLabel: tierLabel(result.tier), rank, slot } });
});

app.get("/gate", async (c) => {
  const sponsors = await pendingSponsors(c.env, c.get("user").id);
  return c.json({ sponsors, ok: sponsors.every((s) => s.joined) });
});

app.post("/mahalla/:code/attempt", async (c) => {
  const user = c.get("user");
  const mahalla = await getMahalla(c.env.DB, c.req.param("code"));
  if (!mahalla) return c.json({ error: "Mahalla topilmadi" }, 404);
  if (mahalla.owner === user.id) return c.json({ error: "O'z mahallangizda o'ynab bo'lmaydi" }, 400);
  if (await isBanned(c.env.DB, user.id)) return c.json({ error: BANNED_ERROR }, 403);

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
  const result = scoreAttempt(mahalla.answers, guesses, mahalla.hidden);

  await ensureUser(c.env.DB, user);
  const ins = await c.env.DB.prepare(
    `INSERT INTO attempts (mahalla_code, friend_tg_id, guesses, correct, total, score10, tier, wish)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(mahalla_code, friend_tg_id) DO NOTHING`,
  )
    .bind(mahalla.code, user.id, JSON.stringify(guesses), result.correct, result.total, result.score10, result.tier, body.wish!.trim())
    .run();
  if (!ins.meta.changes) return c.json({ error: "Siz allaqachon o'ynagansiz" }, 409);

  const [rank, crowd, slot] = await Promise.all([
    rankOf(c.env.DB, mahalla.code, result.score10),
    crowdOf(c.env.DB, mahalla.code),
    slotOf(c.env.DB, mahalla.code, result.tier, ins.meta.last_row_id),
  ]);
  const neighbours = Object.values(crowd).reduce((a, b) => a + b, 0);

  // A failed push must never break a play: it runs after the response and swallows its own errors.
  c.executionCtx.waitUntil(
    tg(c.env.BOT_TOKEN, "sendMessage", {
      chat_id: mahalla.owner,
      text: pushText(user.first_name, result.score10, tierLabel(result.tier), neighbours),
      reply_markup: { inline_keyboard: [[{ text: "Mahallamni ko'rish", url: appLink(c.env.BOT_USERNAME, c.env.APP_SHORT_NAME, "me") }]] },
    }).catch((e) => console.error("push", e)),
  );

  return c.json({ ...result, tierLabel: tierLabel(result.tier), rank, crowd, slot });
});

function pushText(name: string, score10: number, tier: string, neighbours: number): string {
  const head = `${name} mahallangizga ko'chib keldi: ${score10}/10, ${tier.toLowerCase()}.`;
  if (neighbours === WISH_UNLOCK) return `${head}\nChoyxona ochildi. Qo'shnilar tilagini o'qishingiz mumkin.`;
  const next = milestoneState(neighbours).next;
  if (neighbours < WISH_UNLOCK && next) return `${head}\nChoyxona ochilishiga yana ${next.left} ta qo'shni qoldi.`;
  return `${head}\nYangi tilak ham bor.`;
}

app.post("/mahalla/:code/report", async (c) => {
  const user = c.get("user");
  const mahalla = await getMahalla(c.env.DB, c.req.param("code"));
  if (!mahalla) return c.json({ error: "Mahalla topilmadi" }, 404);
  const { idx } = ((await c.req.json().catch(() => ({}))) ?? {}) as { idx?: number };
  if (!Number.isInteger(idx) || !mahalla.questions[idx!] || !isCustom(mahalla.questions[idx!])) {
    return c.json({ error: "Faqat shaxsiy savolga shikoyat qilish mumkin" }, 400);
  }
  if (await isBanned(c.env.DB, user.id)) return c.json({ error: BANNED_ERROR }, 403);
  await c.env.DB.prepare("INSERT OR IGNORE INTO reports (mahalla_code, question_idx, reporter_tg_id) VALUES (?, ?, ?)")
    .bind(mahalla.code, idx, user.id)
    .run();
  const r = await c.env.DB.prepare("SELECT COUNT(*) AS n FROM reports WHERE mahalla_code = ? AND question_idx = ?")
    .bind(mahalla.code, idx)
    .first<{ n: number }>();
  // Auto-hide also recalculates the stored scores, so the owner's dashboard matches the friends' own views.
  if ((r?.n ?? 0) >= REPORTS_TO_HIDE && !mahalla.hidden.includes(idx!)) {
    await setQuestionHidden(c.env.DB, mahalla.code, idx!, true);
  }
  return c.json({ ok: true });
});

// Owner dashboard: neighbours, milestone progress, wishes (closed until the choyxona opens), neighbours' opinion, skins.
app.get("/me/mahalla", async (c) => {
  const user = c.get("user");
  const row = await c.env.DB.prepare("SELECT code FROM mahallas WHERE owner_tg_id = ?").bind(user.id).first<{ code: string }>();
  if (!row) return c.json({ mahalla: null });
  const mahalla = (await getMahalla(c.env.DB, row.code))!;
  const { results } = await c.env.DB.prepare(
    `SELECT a.*, u.first_name, u.username, u.photo_url FROM attempts a JOIN users u ON u.tg_id = a.friend_tg_id
     WHERE a.mahalla_code = ? ORDER BY a.score10 DESC, a.created_at ASC`,
  )
    .bind(mahalla.code)
    .all<AttemptRow>();
  const owned = await c.env.DB.prepare("SELECT skin FROM skins_owned WHERE tg_id = ?").bind(user.id).all<{ skin: string }>();
  const ownedIds = new Set(owned.results.map((o) => o.skin));

  // `seed` keeps each neighbour's house looking the same on every visit without exposing their Telegram id.
  // `slot` is the neighbour's plot within their tier on the town map (arrival order).
  const slots = slotsOf(results);
  const friends = results.map((a) => ({ seed: a.id, name: a.first_name, photo: a.photo_url, score10: a.score10, tier: a.tier, slot: slots.get(a.id) ?? 0 }));
  // Locking counts neighbours, not wishes: an admin hiding a wish never closes the choyxona again.
  const locked = wishesLocked(results.length);
  const wishes = locked
    ? []
    : results
        .filter((a) => !a.wish_hidden)
        .sort((a, b) => b.created_at - a.created_at)
        .map((a) => ({ id: a.id, text: a.wish, author: a.first_name }));

  return c.json({
    mahalla: {
      code: mahalla.code,
      link: mahallaLink(c.env, mahalla.code),
      questionCount: resolve(mahalla.questions, mahalla.hidden).length,
      skin: mahalla.skin,
    },
    friends,
    milestones: milestoneState(results.length),
    wishes,
    wishCount: results.length,
    wishesLocked: locked,
    verdict: verdict(mahalla.questions, mahalla.answers, results.map((a) => JSON.parse(a.guesses))),
    skins: SKINS.map((s) => ({ ...s, owned: s.price === 0 || ownedIds.has(s.id) })),
  });
});

// Picks a skin. A free or already bought skin is applied at once; otherwise returns a Stars invoice link
// and the bot applies the skin when Telegram confirms the payment.
app.post("/skin", async (c) => {
  const user = c.get("user");
  const { skin: id } = ((await c.req.json().catch(() => ({}))) ?? {}) as { skin?: string };
  const skin = typeof id === "string" ? getSkin(id) : undefined;
  if (!skin) return c.json({ error: "Bunday ko'rinish yo'q" }, 400);
  if (await isBanned(c.env.DB, user.id)) return c.json({ error: BANNED_ERROR }, 403);
  const row = await c.env.DB.prepare("SELECT code FROM mahallas WHERE owner_tg_id = ?").bind(user.id).first<{ code: string }>();
  if (!row) return c.json({ error: "Mahalla topilmadi" }, 404);

  const owned =
    skin.price === 0 || !!(await c.env.DB.prepare("SELECT 1 FROM skins_owned WHERE tg_id = ? AND skin = ?").bind(user.id, skin.id).first());
  if (owned) {
    await c.env.DB.prepare("UPDATE mahallas SET skin = ? WHERE code = ?").bind(skin.id, row.code).run();
    return c.json({ applied: true });
  }

  const title = `${skin.label} ko'rinishi`;
  const link = await tg<string>(c.env.BOT_TOKEN, "createInvoiceLink", {
    title,
    description: "Mahallangiz shu uslubda ko'rinadi. Uni ochgan hamma shunday ko'radi.",
    payload: `skin:${skin.id}:${user.id}`,
    currency: "XTR",
    prices: [{ label: title, amount: skin.price }],
  });
  return c.json({ applied: false, link });
});

app.post("/card", async (c) => {
  if (await isBanned(c.env.DB, c.get("user").id)) return c.json({ error: BANNED_ERROR }, 403);
  if (c.req.header("content-type") !== "image/png") return c.json({ error: "PNG kerak" }, 400);
  const buf = await c.req.arrayBuffer();
  if (buf.byteLength === 0 || buf.byteLength > CARD_MAX_BYTES) return c.json({ error: "Rasm hajmi noto'g'ri" }, 400);
  const id = `${newCode(16)}.png`;
  await c.env.BUCKET.put(`cards/${id}`, buf, { httpMetadata: { contentType: "image/png" } });
  return c.json({ url: `${new URL(c.req.url).origin}/api/card/${id}` });
});
