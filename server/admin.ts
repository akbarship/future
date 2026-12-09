// Admin API, mounted at /api/admin after the Telegram auth middleware. Only ADMIN_IDS get past the guard.
// The older key-based routes /admin/setup and /admin/stats are registered before auth in app.ts and stay as they are.

import { Hono } from "hono";
import type { Ctx } from "./app";
import { adminIds, isAdmin, parseSearch } from "./access";
import { TgError, tg } from "./telegram";
import * as q from "./db";

const TASHKENT_OFFSET = 5 * 3600; // UTC+5, no daylight saving
const DAY = 86400;

/** Start of today and of the last 7 days (today included), in Tashkent time, as unix seconds. */
function periodStarts(nowSec = Math.floor(Date.now() / 1000)) {
  const dayStart = Math.floor((nowSec + TASHKENT_OFFSET) / DAY) * DAY - TASHKENT_OFFSET;
  return { dayStart, weekStart: dayStart - 6 * DAY };
}

function offsetOf(raw: string | undefined): number {
  const n = Number(raw ?? 0);
  return Number.isInteger(n) && n >= 0 ? n : 0;
}

function intParam(raw: string): number | null {
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : null;
}

async function boolBody(c: { req: { json(): Promise<unknown> } }, key: string): Promise<boolean | null> {
  const body = (await c.req.json().catch(() => null)) as Record<string, unknown> | null;
  return typeof body?.[key] === "boolean" ? (body[key] as boolean) : null;
}

export const admin = new Hono<Ctx>();

admin.use("*", async (c, next) => {
  if (!isAdmin(c.env, c.get("user").id)) return c.json({ error: "Ruxsat yo'q" }, 403);
  await next();
});

admin.get("/overview", async (c) => {
  const { dayStart, weekStart } = periodStarts();
  const [data, stats] = await Promise.all([q.overview(c.env.DB, dayStart, weekStart), q.questionStats(c.env.DB)]);
  return c.json({ ...data, questions: stats.questions });
});

// ---------- Mahallas and moderation ----------

admin.get("/mahallas", async (c) => {
  return c.json(await q.listMahallas(c.env.DB, parseSearch(c.req.query("q")), offsetOf(c.req.query("offset"))));
});

admin.get("/mahallas/:code", async (c) => {
  const detail = await q.mahallaDetail(c.env.DB, c.req.param("code"));
  return detail ? c.json(detail) : c.json({ error: "Mahalla topilmadi" }, 404);
});

admin.post("/mahallas/:code/questions/:idx", async (c) => {
  const code = c.req.param("code");
  const idx = Number(c.req.param("idx"));
  const hide = await boolBody(c, "hidden");
  if (!Number.isInteger(idx) || hide === null) return c.json({ error: "Noto'g'ri so'rov" }, 400);
  const target = `mahalla:${code}:${idx}`;
  const r = await q.setQuestionHidden(c.env.DB, code, idx, hide, [
    q.audit(c.env.DB, c.get("user").id, hide ? "hide_question" : "show_question", target),
  ]);
  if (r === "not_found") return c.json({ error: "Mahalla topilmadi" }, 404);
  if (r === "not_custom") return c.json({ error: "Faqat shaxsiy savolni yashirish mumkin" }, 400);
  return c.json({ ok: true });
});

admin.post("/attempts/:id/wish", async (c) => {
  const id = intParam(c.req.param("id"));
  const hide = await boolBody(c, "hidden");
  if (!id || hide === null) return c.json({ error: "Noto'g'ri so'rov" }, 400);
  const [res] = await c.env.DB.batch([
    q.setWishHidden(c.env.DB, id, hide),
    q.audit(c.env.DB, c.get("user").id, hide ? "hide_wish" : "show_wish", `attempt:${id}`),
  ]);
  if (!res.meta.changes) return c.json({ error: "Topilmadi" }, 404);
  return c.json({ ok: true });
});

admin.get("/reports", async (c) => c.json({ items: await q.reportQueue(c.env.DB) }));

// ---------- Users ----------

admin.get("/users", async (c) => {
  return c.json(await q.listUsers(c.env.DB, parseSearch(c.req.query("q")), offsetOf(c.req.query("offset"))));
});

admin.get("/users/:id", async (c) => {
  const id = intParam(c.req.param("id"));
  const detail = id ? await q.userDetail(c.env.DB, id) : null;
  return detail ? c.json({ ...detail, isAdmin: adminIds(c.env).includes(detail.id) }) : c.json({ error: "Foydalanuvchi topilmadi" }, 404);
});

admin.post("/users/:id/ban", async (c) => {
  const id = intParam(c.req.param("id"));
  const banned = await boolBody(c, "banned");
  if (!id || banned === null) return c.json({ error: "Noto'g'ri so'rov" }, 400);
  if (isAdmin(c.env, id)) return c.json({ error: "Adminni bloklab bo'lmaydi" }, 400);
  const [res] = await c.env.DB.batch([
    q.setBanned(c.env.DB, id, banned),
    q.audit(c.env.DB, c.get("user").id, banned ? "ban" : "unban", `user:${id}`),
  ]);
  if (!res.meta.changes) return c.json({ error: "Foydalanuvchi topilmadi" }, 404);
  return c.json({ ok: true });
});

// ---------- Payments ----------

admin.get("/payments", async (c) => c.json(await q.listPayments(c.env.DB, offsetOf(c.req.query("offset")))));

// Returns the Stars through Telegram first, then takes the skin back. If Telegram says the charge was
// already refunded (for example a retry after a timeout), the database still catches up.
admin.post("/payments/:id/refund", async (c) => {
  const id = intParam(c.req.param("id"));
  const p = id ? await q.getPayment(c.env.DB, id) : null;
  if (!p) return c.json({ error: "To'lov topilmadi" }, 404);
  if (p.refunded_at) return c.json({ error: "Bu to'lov allaqachon qaytarilgan" }, 409);
  if (p.provider !== "stars") return c.json({ error: "Faqat Stars to'lovini qaytarish mumkin" }, 400);

  try {
    await tg(c.env.BOT_TOKEN, "refundStarPayment", { user_id: p.tg_id, telegram_payment_charge_id: p.charge_id });
  } catch (e) {
    if (!(e instanceof TgError && e.message.includes("CHARGE_ALREADY_REFUNDED"))) {
      return c.json({ error: `Telegram: ${(e as Error).message}` }, 502);
    }
  }
  await c.env.DB.batch([...q.refundStatements(c.env.DB, p), q.audit(c.env.DB, c.get("user").id, "refund", `payment:${p.id}`)]);
  return c.json({ ok: true });
});

// ---------- Sponsors ----------

admin.get("/sponsors", async (c) => c.json({ items: await q.listSponsors(c.env.DB) }));

admin.post("/sponsors", async (c) => {
  const b = (await c.req.json().catch(() => null)) as { channel_id?: unknown; url?: unknown; title?: unknown } | null;
  const channel = typeof b?.channel_id === "string" ? b.channel_id.trim() : "";
  const url = typeof b?.url === "string" ? b.url.trim() : "";
  const title = typeof b?.title === "string" ? b.title.trim() : "";
  if (!/^(@[A-Za-z0-9_]{4,}|-100\d+)$/.test(channel)) return c.json({ error: "Kanal: @username yoki -100... id" }, 400);
  if (!/^https:\/\/t\.me\/\S+$/.test(url)) return c.json({ error: "Havola https://t.me/ bilan boshlansin" }, 400);
  if (!title || title.length > 60) return c.json({ error: "Nomi 1–60 belgi" }, 400);
  await c.env.DB.batch([q.upsertSponsor(c.env.DB, channel, url, title), q.audit(c.env.DB, c.get("user").id, "sponsor_add", `sponsor:${channel}`)]);
  return c.json({ ok: true });
});

admin.post("/sponsors/active", async (c) => {
  const b = (await c.req.json().catch(() => null)) as { channel_id?: unknown; active?: unknown } | null;
  if (typeof b?.channel_id !== "string" || typeof b.active !== "boolean") return c.json({ error: "Noto'g'ri so'rov" }, 400);
  const [res] = await c.env.DB.batch([
    q.setSponsorActive(c.env.DB, b.channel_id, b.active),
    q.audit(c.env.DB, c.get("user").id, b.active ? "sponsor_on" : "sponsor_off", `sponsor:${b.channel_id}`),
  ]);
  if (!res.meta.changes) return c.json({ error: "Homiy topilmadi" }, 404);
  return c.json({ ok: true });
});
