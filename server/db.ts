// SQL for the admin panel and the shared moderation paths. Older routes in app.ts keep their inline SQL for now.

import { getPool, isCustom, POOL, type MahallaQuestion } from "../shared/questions";
import { rescore, type TierId } from "../shared/score";
import { WISH_UNLOCK } from "../shared/mahalla";
import { DEFAULT_SKIN, getSkin } from "../shared/skins";
import type { Search } from "./access";

export const PAGE = 50;

/** A neighbour's plot within their tier: how many in the same tier arrived before them. */
export async function slotOf(db: D1Database, code: string, tier: TierId, attemptId: number): Promise<number> {
  const r = await db
    .prepare("SELECT COUNT(*) AS n FROM attempts WHERE mahalla_code = ? AND tier = ? AND id < ?")
    .bind(code, tier, attemptId)
    .first<{ n: number }>();
  return r?.n ?? 0;
}
const BATCH = 100;

const n0 = (v: number | null | undefined) => v ?? 0;

/** Runs statements in D1 batches of at most BATCH. */
async function runBatched(db: D1Database, stmts: D1PreparedStatement[]) {
  for (let i = 0; i < stmts.length; i += BATCH) await db.batch(stmts.slice(i, i + BATCH));
}

export function audit(db: D1Database, adminId: number, action: string, target: string): D1PreparedStatement {
  return db.prepare("INSERT INTO admin_actions (admin_tg_id, action, target) VALUES (?, ?, ?)").bind(adminId, action, target);
}

// ---------- Stats ----------

/** Owner-answer distribution per pool question. Data source for the "Statistika" reels. */
export async function questionStats(db: D1Database) {
  const { results } = await db.prepare("SELECT questions, answers FROM mahallas").all<{ questions: string; answers: string }>();
  const counts: Record<string, number[]> = Object.fromEntries(POOL.map((p) => [p.id, new Array(p.options.length).fill(0)]));
  for (const r of results) {
    const qs = JSON.parse(r.questions) as MahallaQuestion[];
    const as = JSON.parse(r.answers) as number[];
    qs.forEach((q, i) => {
      if (!isCustom(q) && counts[q.id]) counts[q.id][as[i]]++;
    });
  }
  const users = await db.prepare("SELECT COUNT(*) AS n FROM users").first<{ n: number }>();
  const attempts = await db.prepare("SELECT COUNT(*) AS n FROM attempts").first<{ n: number }>();
  return {
    users: users?.n ?? 0,
    mahallas: results.length,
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
  };
}

export interface Period {
  total: number;
  today: number;
  week: number;
}

/** Totals for all time, since `dayStart` and since `weekStart` (unix seconds). Stars exclude refunds. */
export async function overview(db: D1Database, dayStart: number, weekStart: number) {
  const period = (table: string) =>
    db
      .prepare(`SELECT COUNT(*) AS total, SUM(created_at >= ?) AS today, SUM(created_at >= ?) AS week FROM ${table}`)
      .bind(dayStart, weekStart)
      .first<Period>()
      .then((r) => ({ total: n0(r?.total), today: n0(r?.today), week: n0(r?.week) }));
  const count = (sql: string, ...binds: unknown[]) =>
    db
      .prepare(sql)
      .bind(...binds)
      .first<{ n: number }>()
      .then((r) => n0(r?.n));

  const [users, mahallas, plays, stars, withNeighbour, choyxona, buyers, sold] = await Promise.all([
    period("users"),
    period("mahallas"),
    period("attempts"),
    db
      .prepare(
        `SELECT COALESCE(SUM(amount), 0) AS total,
           COALESCE(SUM(CASE WHEN created_at >= ? THEN amount END), 0) AS today,
           COALESCE(SUM(CASE WHEN created_at >= ? THEN amount END), 0) AS week
         FROM payments WHERE provider = 'stars' AND refunded_at IS NULL`,
      )
      .bind(dayStart, weekStart)
      .first<Period>()
      .then((r) => ({ total: n0(r?.total), today: n0(r?.today), week: n0(r?.week) })),
    count("SELECT COUNT(DISTINCT mahalla_code) AS n FROM attempts"),
    count("SELECT COUNT(*) AS n FROM (SELECT 1 FROM attempts GROUP BY mahalla_code HAVING COUNT(*) >= ?)", WISH_UNLOCK),
    count("SELECT COUNT(DISTINCT tg_id) AS n FROM payments WHERE refunded_at IS NULL"),
    db
      .prepare("SELECT target, COUNT(*) AS n, SUM(amount) AS stars FROM payments WHERE refunded_at IS NULL GROUP BY target ORDER BY n DESC")
      .all<{ target: string; n: number; stars: number }>(),
  ]);

  return {
    users,
    mahallas,
    plays,
    stars,
    funnel: [
      { id: "users", n: users.total },
      { id: "created", n: mahallas.total },
      { id: "neighbour", n: withNeighbour },
      { id: "choyxona", n: choyxona },
      { id: "bought", n: buyers },
    ],
    skins: sold.results.map((s) => {
      const id = s.target.replace(/^skin:/, "");
      return { id, label: getSkin(id)?.label ?? id, n: s.n, stars: s.stars };
    }),
  };
}

// ---------- Mahallas ----------

/** `? IS NULL OR ...` lets an empty search list everything with the same statement. */
const LIKE = "LIKE ? ESCAPE '\\'";

export async function listMahallas(db: D1Database, s: Search, offset: number) {
  const { results } = await db
    .prepare(
      `SELECT m.code, m.skin, m.created_at, m.owner_tg_id, u.first_name, u.username, u.banned,
         (SELECT COUNT(*) FROM attempts a WHERE a.mahalla_code = m.code) AS neighbours
       FROM mahallas m JOIN users u ON u.tg_id = m.owner_tg_id
       WHERE (? IS NULL OR m.code = ? OR u.tg_id = ? OR u.first_name ${LIKE} OR u.username ${LIKE})
       ORDER BY m.created_at DESC, m.rowid DESC LIMIT ? OFFSET ?`,
    )
    .bind(s.like, s.code, s.tgId, s.like, s.like, PAGE + 1, offset)
    .all<{
      code: string;
      skin: string;
      created_at: number;
      owner_tg_id: number;
      first_name: string;
      username: string | null;
      banned: number;
      neighbours: number;
    }>();
  return {
    items: results.slice(0, PAGE).map((r) => ({
      code: r.code,
      skin: r.skin,
      createdAt: r.created_at,
      neighbours: r.neighbours,
      owner: { id: r.owner_tg_id, name: r.first_name, username: r.username, banned: !!r.banned },
    })),
    more: results.length > PAGE,
  };
}

interface MahallaRow {
  code: string;
  owner_tg_id: number;
  questions: string;
  answers: string;
  hidden_custom: string;
  skin: string;
  created_at: number;
}

export async function mahallaDetail(db: D1Database, code: string) {
  const m = await db.prepare("SELECT * FROM mahallas WHERE code = ?").bind(code).first<MahallaRow>();
  if (!m) return null;
  const [owner, reports, attempts] = await Promise.all([
    db
      .prepare("SELECT tg_id, first_name, username, banned FROM users WHERE tg_id = ?")
      .bind(m.owner_tg_id)
      .first<{ tg_id: number; first_name: string; username: string | null; banned: number }>(),
    db
      .prepare("SELECT question_idx, COUNT(*) AS n FROM reports WHERE mahalla_code = ? GROUP BY question_idx")
      .bind(code)
      .all<{ question_idx: number; n: number }>(),
    db
      .prepare(
        `SELECT a.id, a.friend_tg_id, a.score10, a.tier, a.wish, a.wish_hidden, a.created_at, u.first_name, u.username
         FROM attempts a JOIN users u ON u.tg_id = a.friend_tg_id
         WHERE a.mahalla_code = ? ORDER BY a.score10 DESC, a.created_at ASC`,
      )
      .bind(code)
      .all<{
        id: number;
        friend_tg_id: number;
        score10: number;
        tier: TierId;
        wish: string;
        wish_hidden: number;
        created_at: number;
        first_name: string;
        username: string | null;
      }>(),
  ]);

  const questions = JSON.parse(m.questions) as MahallaQuestion[];
  const answers = JSON.parse(m.answers) as number[];
  const hidden = JSON.parse(m.hidden_custom) as number[];
  const reportsBy = new Map(reports.results.map((r) => [r.question_idx, r.n]));

  return {
    code: m.code,
    skin: m.skin,
    createdAt: m.created_at,
    owner: { id: m.owner_tg_id, name: owner?.first_name ?? "?", username: owner?.username ?? null, banned: !!owner?.banned },
    questions: questions.map((rq, idx) => {
      const custom = isCustom(rq);
      const src = custom ? rq : getPool(rq.id);
      return {
        idx,
        custom,
        q: src?.q ?? "",
        answer: src?.options[answers[idx]] ?? "",
        hidden: hidden.includes(idx),
        reports: reportsBy.get(idx) ?? 0,
      };
    }),
    neighbours: attempts.results.map((a) => ({
      id: a.id,
      user: { id: a.friend_tg_id, name: a.first_name, username: a.username },
      score10: a.score10,
      tier: a.tier,
      wish: a.wish,
      wishHidden: !!a.wish_hidden,
      createdAt: a.created_at,
    })),
  };
}

/**
 * Hides or shows a custom question and recalculates every stored score of that mahalla.
 * Showing a question also clears its reports, so the next report does not hide it again at once.
 * `extra` statements (an audit row) run in the first batch with the mahalla update.
 */
export async function setQuestionHidden(
  db: D1Database,
  code: string,
  idx: number,
  hide: boolean,
  extra: D1PreparedStatement[] = [],
): Promise<"ok" | "not_found" | "not_custom"> {
  const m = await db.prepare("SELECT questions, answers, hidden_custom FROM mahallas WHERE code = ?").bind(code).first<MahallaRow>();
  if (!m) return "not_found";
  const questions = JSON.parse(m.questions) as MahallaQuestion[];
  if (!questions[idx] || !isCustom(questions[idx])) return "not_custom";

  const current = new Set(JSON.parse(m.hidden_custom) as number[]);
  if (hide) current.add(idx);
  else current.delete(idx);
  const hidden = [...current].sort((a, b) => a - b);

  const { results } = await db
    .prepare("SELECT id, guesses FROM attempts WHERE mahalla_code = ?")
    .bind(code)
    .all<{ id: number; guesses: string }>();
  const scores = rescore(
    JSON.parse(m.answers) as number[],
    results.map((a) => ({ id: a.id, guesses: JSON.parse(a.guesses) as Record<number, number> })),
    hidden,
  );

  const stmts: D1PreparedStatement[] = [
    db.prepare("UPDATE mahallas SET hidden_custom = ? WHERE code = ?").bind(JSON.stringify(hidden), code),
    ...(hide ? [] : [db.prepare("DELETE FROM reports WHERE mahalla_code = ? AND question_idx = ?").bind(code, idx)]),
    ...extra,
    ...scores.map((s) =>
      db.prepare("UPDATE attempts SET correct = ?, total = ?, score10 = ?, tier = ? WHERE id = ?").bind(s.correct, s.total, s.score10, s.tier, s.id),
    ),
  ];
  await runBatched(db, stmts);
  return "ok";
}

/** Custom questions with at least one report, the most reported first. */
export async function reportQueue(db: D1Database) {
  const { results } = await db
    .prepare(
      `SELECT r.mahalla_code AS code, r.question_idx AS idx, COUNT(*) AS n, MAX(r.created_at) AS last,
         m.questions, m.hidden_custom, u.first_name
       FROM reports r JOIN mahallas m ON m.code = r.mahalla_code JOIN users u ON u.tg_id = m.owner_tg_id
       GROUP BY r.mahalla_code, r.question_idx ORDER BY n DESC, last DESC LIMIT 100`,
    )
    .all<{ code: string; idx: number; n: number; last: number; questions: string; hidden_custom: string; first_name: string }>();
  return results.map((r) => {
    const q = (JSON.parse(r.questions) as MahallaQuestion[])[r.idx];
    return {
      code: r.code,
      idx: r.idx,
      reports: r.n,
      lastAt: r.last,
      owner: r.first_name,
      q: q && isCustom(q) ? q.q : "",
      options: q && isCustom(q) ? q.options : [],
      hidden: (JSON.parse(r.hidden_custom) as number[]).includes(r.idx),
    };
  });
}

export function setWishHidden(db: D1Database, attemptId: number, hide: boolean) {
  return db.prepare("UPDATE attempts SET wish_hidden = ? WHERE id = ?").bind(hide ? 1 : 0, attemptId);
}

// ---------- Users ----------

export async function listUsers(db: D1Database, s: Search, offset: number) {
  const { results } = await db
    .prepare(
      `SELECT u.tg_id, u.first_name, u.username, u.banned, u.created_at, m.code
       FROM users u LEFT JOIN mahallas m ON m.owner_tg_id = u.tg_id
       WHERE (? IS NULL OR u.tg_id = ? OR m.code = ? OR u.first_name ${LIKE} OR u.username ${LIKE})
       ORDER BY u.created_at DESC, u.tg_id DESC LIMIT ? OFFSET ?`,
    )
    .bind(s.like, s.tgId, s.code, s.like, s.like, PAGE + 1, offset)
    .all<{ tg_id: number; first_name: string; username: string | null; banned: number; created_at: number; code: string | null }>();
  return {
    items: results.slice(0, PAGE).map((u) => ({
      id: u.tg_id,
      name: u.first_name,
      username: u.username,
      banned: !!u.banned,
      createdAt: u.created_at,
      mahallaCode: u.code,
    })),
    more: results.length > PAGE,
  };
}

export async function userDetail(db: D1Database, id: number) {
  const u = await db
    .prepare("SELECT tg_id, first_name, username, banned, created_at FROM users WHERE tg_id = ?")
    .bind(id)
    .first<{ tg_id: number; first_name: string; username: string | null; banned: number; created_at: number }>();
  if (!u) return null;
  const [mahalla, plays, payments, skins] = await Promise.all([
    db
      .prepare(
        `SELECT m.code, m.skin, m.created_at, (SELECT COUNT(*) FROM attempts a WHERE a.mahalla_code = m.code) AS neighbours
         FROM mahallas m WHERE m.owner_tg_id = ?`,
      )
      .bind(id)
      .first<{ code: string; skin: string; created_at: number; neighbours: number }>(),
    db
      .prepare(
        `SELECT a.id, a.mahalla_code, a.score10, a.tier, a.wish, a.wish_hidden, a.created_at, o.first_name AS owner_name
         FROM attempts a JOIN mahallas m ON m.code = a.mahalla_code JOIN users o ON o.tg_id = m.owner_tg_id
         WHERE a.friend_tg_id = ? ORDER BY a.created_at DESC LIMIT 100`,
      )
      .bind(id)
      .all<{
        id: number;
        mahalla_code: string;
        score10: number;
        tier: TierId;
        wish: string;
        wish_hidden: number;
        created_at: number;
        owner_name: string;
      }>(),
    listPaymentsWhere(db, "p.tg_id = ?", [id], 0, 100),
    db.prepare("SELECT skin FROM skins_owned WHERE tg_id = ?").bind(id).all<{ skin: string }>(),
  ]);
  return {
    id: u.tg_id,
    name: u.first_name,
    username: u.username,
    banned: !!u.banned,
    createdAt: u.created_at,
    mahalla: mahalla
      ? { code: mahalla.code, skin: mahalla.skin, createdAt: mahalla.created_at, neighbours: mahalla.neighbours }
      : null,
    plays: plays.results.map((a) => ({
      id: a.id,
      code: a.mahalla_code,
      owner: a.owner_name,
      score10: a.score10,
      tier: a.tier,
      wish: a.wish,
      wishHidden: !!a.wish_hidden,
      createdAt: a.created_at,
    })),
    payments: payments.items,
    skins: skins.results.map((s) => s.skin),
  };
}

export function setBanned(db: D1Database, id: number, banned: boolean) {
  return db.prepare("UPDATE users SET banned = ? WHERE tg_id = ?").bind(banned ? 1 : 0, id);
}

// ---------- Payments ----------

export interface PaymentRow {
  id: number;
  tg_id: number;
  target: string;
  provider: string;
  amount: number;
  charge_id: string;
  created_at: number;
  refunded_at: number | null;
}

async function listPaymentsWhere(db: D1Database, where: string, binds: unknown[], offset: number, limit = PAGE) {
  const { results } = await db
    .prepare(
      `SELECT p.*, u.first_name, u.username FROM payments p LEFT JOIN users u ON u.tg_id = p.tg_id
       WHERE ${where} ORDER BY p.created_at DESC, p.id DESC LIMIT ? OFFSET ?`,
    )
    .bind(...binds, limit + 1, offset)
    .all<PaymentRow & { first_name: string | null; username: string | null }>();
  return {
    items: results.slice(0, limit).map((p) => {
      const skin = p.target.replace(/^skin:/, "");
      return {
        id: p.id,
        user: { id: p.tg_id, name: p.first_name ?? "?", username: p.username },
        skin,
        skinLabel: getSkin(skin)?.label ?? skin,
        provider: p.provider,
        amount: p.amount,
        createdAt: p.created_at,
        refundedAt: p.refunded_at,
      };
    }),
    more: results.length > limit,
  };
}

export function listPayments(db: D1Database, offset: number) {
  return listPaymentsWhere(db, "1 = 1", [], offset);
}

export function getPayment(db: D1Database, id: number) {
  return db.prepare("SELECT * FROM payments WHERE id = ?").bind(id).first<PaymentRow>();
}

/**
 * Marks a payment refunded and takes the skin back, unless another live payment still covers it.
 * Runs after Telegram has returned the Stars. Statements run in order: the payment is marked first.
 */
export function refundStatements(db: D1Database, p: PaymentRow): D1PreparedStatement[] {
  const skin = p.target.replace(/^skin:/, "");
  const stillPaid = "SELECT 1 FROM payments WHERE tg_id = ? AND target = ? AND refunded_at IS NULL";
  return [
    db.prepare("UPDATE payments SET refunded_at = unixepoch() WHERE id = ?").bind(p.id),
    db.prepare(`DELETE FROM skins_owned WHERE tg_id = ? AND skin = ? AND NOT EXISTS (${stillPaid})`).bind(p.tg_id, skin, p.tg_id, p.target),
    db
      .prepare(`UPDATE mahallas SET skin = ? WHERE owner_tg_id = ? AND skin = ? AND NOT EXISTS (${stillPaid})`)
      .bind(DEFAULT_SKIN, p.tg_id, skin, p.tg_id, p.target),
  ];
}

// ---------- Sponsors (shared with the bot commands) ----------

export interface SponsorRow {
  channel_id: string;
  title: string;
  url: string;
  active: number;
}

export async function listSponsors(db: D1Database) {
  const { results } = await db.prepare("SELECT * FROM sponsors ORDER BY active DESC, title").all<SponsorRow>();
  return results;
}

export function upsertSponsor(db: D1Database, channel: string, url: string, title: string) {
  return db
    .prepare(
      "INSERT INTO sponsors (channel_id, url, title, active) VALUES (?, ?, ?, 1) ON CONFLICT(channel_id) DO UPDATE SET url = excluded.url, title = excluded.title, active = 1",
    )
    .bind(channel, url, title);
}

export function setSponsorActive(db: D1Database, channel: string, active: boolean) {
  return db.prepare("UPDATE sponsors SET active = ? WHERE channel_id = ?").bind(active ? 1 : 0, channel);
}
