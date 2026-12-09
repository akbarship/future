import { webApp } from "./tg";
import type { MahallaQuestion, ResolvedQuestion } from "../../../shared/questions";
import type { ScoreResult, TierId, VerdictLine } from "../../../shared/score";
import type { MilestoneState } from "../../../shared/mahalla";
import type { Skin } from "../../../shared/skins";

export class ApiError extends Error {
  constructor(message: string, public status: number, public data: unknown) {
    super(message);
  }
}

function authHeaders(): Record<string, string> {
  if (webApp) return { "x-init-data": webApp.initData };
  // Dev browser: ?dev=<id>&name=<name> acts as that user (server accepts only with DEV_AUTH=1).
  const p = new URLSearchParams(location.search);
  const id = Number(p.get("dev") ?? 1);
  return { "x-dev-user": JSON.stringify({ id, first_name: p.get("name") ?? `Dev${id}` }) };
}

async function call<T>(method: string, path: string, body?: unknown, raw?: Blob): Promise<T> {
  const res = await fetch(`/api${path}`, {
    method,
    headers: {
      ...authHeaders(),
      ...(raw ? { "content-type": raw.type } : body !== undefined ? { "content-type": "application/json" } : {}),
    },
    body: raw ?? (body !== undefined ? JSON.stringify(body) : undefined),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError((data as { error?: string }).error ?? "Xatolik", res.status, data);
  return data as T;
}

export interface Me {
  user: { id: number; first_name: string; photo_url?: string };
  mahallaCode: string | null;
  mahallaLink: string | null;
  isAdmin: boolean;
}

export interface Sponsor {
  title: string;
  url: string;
  joined: boolean;
}

export type Crowd = Record<TierId, number>;

export interface AttemptResult extends ScoreResult {
  tierLabel: string;
  rank: number;
  slot: number; // the viewer's plot within their tier on the town map
}

export interface MahallaView {
  code: string;
  owner: { name: string; photo: string | null };
  isOwner: boolean;
  questions: ResolvedQuestion[];
  skin: string;
  crowd: Crowd;
  result: AttemptResult | null;
}

export interface Friend {
  seed: number;
  name: string;
  photo: string | null;
  score10: number;
  tier: TierId;
  slot: number;
}

export interface Wish {
  id: number;
  text: string;
  author: string;
}

export interface OwnedSkin extends Skin {
  owned: boolean;
}

export interface Dashboard {
  mahalla: { code: string; link: string; questionCount: number; skin: string } | null;
  friends: Friend[];
  milestones: MilestoneState;
  wishes: Wish[];
  wishCount: number;
  wishesLocked: boolean;
  verdict: VerdictLine[];
  skins: OwnedSkin[];
}

// ---------- Admin ----------

export interface Period {
  total: number;
  today: number;
  week: number;
}

export interface AdminOverview {
  users: Period;
  mahallas: Period;
  plays: Period;
  stars: Period;
  funnel: { id: "users" | "created" | "neighbour" | "choyxona" | "bought"; n: number }[];
  skins: { id: string; label: string; n: number; stars: number }[];
  questions: { id: string; q: string; answered: number; options: { o: string; pct: number }[] }[];
}

export interface Page<T> {
  items: T[];
  more: boolean;
}

export interface AdminUserRef {
  id: number;
  name: string;
  username: string | null;
}

export interface AdminMahallaRow {
  code: string;
  skin: string;
  createdAt: number;
  neighbours: number;
  owner: AdminUserRef & { banned: boolean };
}

export interface AdminMahalla {
  code: string;
  skin: string;
  createdAt: number;
  owner: AdminUserRef & { banned: boolean };
  questions: { idx: number; custom: boolean; q: string; answer: string; hidden: boolean; reports: number }[];
  neighbours: { id: number; user: AdminUserRef; score10: number; tier: TierId; wish: string; wishHidden: boolean; createdAt: number }[];
}

export interface AdminReport {
  code: string;
  idx: number;
  reports: number;
  lastAt: number;
  owner: string;
  q: string;
  options: string[];
  hidden: boolean;
}

export interface AdminUserRow extends AdminUserRef {
  banned: boolean;
  createdAt: number;
  mahallaCode: string | null;
}

export interface AdminPayment {
  id: number;
  user: AdminUserRef;
  skin: string;
  skinLabel: string;
  provider: string;
  amount: number;
  createdAt: number;
  refundedAt: number | null;
}

export interface AdminUser extends AdminUserRef {
  banned: boolean;
  isAdmin: boolean;
  createdAt: number;
  mahalla: { code: string; skin: string; createdAt: number; neighbours: number } | null;
  plays: { id: number; code: string; owner: string; score10: number; tier: TierId; wish: string; wishHidden: boolean; createdAt: number }[];
  payments: AdminPayment[];
  skins: string[];
}

export interface AdminSponsor {
  channel_id: string;
  title: string;
  url: string;
  active: number;
}

const qs = (params: Record<string, string | number | undefined>) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== "") p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : "";
};

const adminApi = {
  overview: () => call<AdminOverview>("GET", "/admin/overview"),
  mahallas: (q: string, offset = 0) => call<Page<AdminMahallaRow>>("GET", `/admin/mahallas${qs({ q, offset })}`),
  mahalla: (code: string) => call<AdminMahalla>("GET", `/admin/mahallas/${encodeURIComponent(code)}`),
  setQuestionHidden: (code: string, idx: number, hidden: boolean) =>
    call<{ ok: true }>("POST", `/admin/mahallas/${encodeURIComponent(code)}/questions/${idx}`, { hidden }),
  setWishHidden: (attemptId: number, hidden: boolean) => call<{ ok: true }>("POST", `/admin/attempts/${attemptId}/wish`, { hidden }),
  reports: () => call<{ items: AdminReport[] }>("GET", "/admin/reports"),
  users: (q: string, offset = 0) => call<Page<AdminUserRow>>("GET", `/admin/users${qs({ q, offset })}`),
  user: (id: number) => call<AdminUser>("GET", `/admin/users/${id}`),
  setBanned: (id: number, banned: boolean) => call<{ ok: true }>("POST", `/admin/users/${id}/ban`, { banned }),
  payments: (offset = 0) => call<Page<AdminPayment>>("GET", `/admin/payments${qs({ offset })}`),
  refund: (id: number) => call<{ ok: true }>("POST", `/admin/payments/${id}/refund`, {}),
  sponsors: () => call<{ items: AdminSponsor[] }>("GET", "/admin/sponsors"),
  addSponsor: (channel_id: string, url: string, title: string) => call<{ ok: true }>("POST", "/admin/sponsors", { channel_id, url, title }),
  setSponsorActive: (channel_id: string, active: boolean) => call<{ ok: true }>("POST", "/admin/sponsors/active", { channel_id, active }),
};

export const api = {
  admin: adminApi,
  me: () => call<Me>("GET", "/me"),
  createMahalla: (questions: MahallaQuestion[], answers: number[]) =>
    call<{ code: string; link: string }>("POST", "/mahalla", { questions, answers }),
  mahalla: (code: string) => call<MahallaView>("GET", `/mahalla/${code}`),
  gate: () => call<{ sponsors: Sponsor[]; ok: boolean }>("GET", "/gate"),
  attempt: (code: string, guesses: Record<number, number>, wish: string) =>
    call<AttemptResult & { crowd: Crowd }>("POST", `/mahalla/${code}/attempt`, { guesses, wish }),
  report: (code: string, idx: number) => call<{ ok: true }>("POST", `/mahalla/${code}/report`, { idx }),
  dashboard: () => call<Dashboard>("GET", "/me/mahalla"),
  /** Applies a free or owned skin, or returns a payment link for one that is not bought yet. */
  setSkin: (skin: string) => call<{ applied: boolean; link?: string }>("POST", "/skin", { skin }),
  uploadCard: (png: Blob) => call<{ url: string }>("POST", "/card", undefined, png),
};
