// Who may do what: the admin list, bans, and the admin search box.

import type { Env } from "./app";

export function adminIds(env: Pick<Env, "ADMIN_IDS">): number[] {
  return (env.ADMIN_IDS ?? "")
    .split(",")
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isInteger(n) && n > 0);
}

export function isAdmin(env: Pick<Env, "ADMIN_IDS">, id?: number): boolean {
  return !!id && adminIds(env).includes(id);
}

export async function isBanned(db: D1Database, id: number): Promise<boolean> {
  const r = await db.prepare("SELECT banned FROM users WHERE tg_id = ?").bind(id).first<{ banned: number }>();
  return !!r?.banned;
}

export const BANNED_ERROR = "Hisobingiz bloklangan";

// Same alphabet as newCode() in app.ts.
const CODE_RE = /^[a-km-np-z2-9]{8}$/;

export interface Search {
  code: string | null; // set when the input looks like a mahalla code
  tgId: number | null; // set when the input is all digits
  like: string | null; // LIKE pattern for names and usernames, null when the box is empty
}

/** Reads the admin search box: a mahalla code, a Telegram id, a name or an @username. */
export function parseSearch(raw: string | undefined | null): Search {
  const q = (raw ?? "").trim().replace(/^@/, "");
  if (!q) return { code: null, tgId: null, like: null };
  const lower = q.toLowerCase();
  return {
    code: CODE_RE.test(lower) ? lower : null,
    tgId: /^\d{1,15}$/.test(q) ? Number(q) : null,
    like: `%${q.replace(/[\\%_]/g, (ch) => `\\${ch}`)}%`,
  };
}
