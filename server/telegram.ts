// Minimal Bot API client over fetch (works in Workers without extra deps).

export class TgError extends Error {}

export async function tg<T = unknown>(token: string, method: string, params: Record<string, unknown> = {}): Promise<T> {
  const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(params),
  });
  const data = (await res.json()) as { ok: boolean; result: T; description?: string };
  if (!data.ok) throw new TgError(`${method}: ${data.description ?? res.status}`);
  return data.result;
}

const MEMBER_STATUSES = new Set(["creator", "administrator", "member"]);

/** True if the user is in the channel. The bot must be admin there. */
export async function isMember(token: string, chatId: string, userId: number): Promise<boolean> {
  try {
    const m = await tg<{ status: string; is_member?: boolean }>(token, "getChatMember", { chat_id: chatId, user_id: userId });
    return MEMBER_STATUSES.has(m.status) || (m.status === "restricted" && m.is_member === true);
  } catch {
    // Misconfigured sponsor (bot not admin) must not block every user.
    return true;
  }
}

export function appLink(botUsername: string, appShortName: string, startParam?: string): string {
  const base = `https://t.me/${botUsername}/${appShortName}`;
  return startParam ? `${base}?startapp=${encodeURIComponent(startParam)}` : base;
}
