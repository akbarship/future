import { webApp } from "./tg";
import type { RocketQuestion, ResolvedQuestion } from "../../../shared/questions";
import type { ScoreResult, TierId, VerdictLine } from "../../../shared/score";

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
  user: { id: number; first_name: string };
  rocketCode: string | null;
  rocketLink: string | null;
}

export interface Sponsor {
  title: string;
  url: string;
  joined: boolean;
}

export interface AttemptResult extends ScoreResult {
  tierLabel: string;
  rank: number;
}

export interface RocketView {
  code: string;
  owner: { name: string; photo: string | null };
  isOwner: boolean;
  questions: ResolvedQuestion[];
  result: AttemptResult | null;
}

export interface Friend {
  name: string;
  photo: string | null;
  score10: number;
  tier: TierId;
}

export interface Wish {
  id: number;
  text: string;
  author: string | null;
}

export interface Dashboard {
  rocket: { code: string; link: string; questionCount: number } | null;
  friends: Friend[];
  wishes: Wish[];
  verdict: VerdictLine[];
  prices: { one: number; all: number };
}

export const api = {
  me: () => call<Me>("GET", "/me"),
  createRocket: (questions: RocketQuestion[], answers: number[]) =>
    call<{ code: string; link: string }>("POST", "/rocket", { questions, answers }),
  rocket: (code: string) => call<RocketView>("GET", `/rocket/${code}`),
  gate: () => call<{ sponsors: Sponsor[]; ok: boolean }>("GET", "/gate"),
  attempt: (code: string, guesses: Record<number, number>, wish: string) =>
    call<AttemptResult>("POST", `/rocket/${code}/attempt`, { guesses, wish }),
  report: (code: string, idx: number) => call<{ ok: true }>("POST", `/rocket/${code}/report`, { idx }),
  dashboard: () => call<Dashboard>("GET", "/me/rocket"),
  reveal: (target: number | "all") => call<{ link: string }>("POST", "/reveal", { target }),
  uploadCard: (png: Blob) => call<{ url: string }>("POST", "/card", undefined, png),
};
