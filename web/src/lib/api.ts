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

export const api = {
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
