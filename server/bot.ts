import type { Env } from "./app";
import { PRICE_ALL, PRICE_ONE } from "./config";
import { appLink, tg } from "./telegram";

interface Message {
  chat: { id: number };
  from?: { id: number; first_name: string };
  text?: string;
  successful_payment?: { invoice_payload: string; total_amount: number; telegram_payment_charge_id: string };
}

interface Update {
  message?: Message;
  pre_checkout_query?: { id: string; from: { id: number }; invoice_payload: string; total_amount: number };
}

function isAdmin(env: Env, id?: number): boolean {
  return !!id && (env.ADMIN_IDS ?? "").split(",").map((s) => s.trim()).includes(String(id));
}

// payload shapes: "one:<attemptId>:<userId>" | "all:<rocketCode>:<userId>"
function parsePayload(p: string) {
  const [kind, target, user] = p.split(":");
  if ((kind !== "one" && kind !== "all") || !target || !user) return null;
  return { kind, target, user: Number(user) } as const;
}

export async function handleUpdate(env: Env, update: Update): Promise<void> {
  const pcq = update.pre_checkout_query;
  if (pcq) {
    const p = parsePayload(pcq.invoice_payload);
    const expected = p?.kind === "all" ? PRICE_ALL : PRICE_ONE;
    const ok = !!p && p.user === pcq.from.id && pcq.total_amount === expected;
    await tg(env.BOT_TOKEN, "answerPreCheckoutQuery", {
      pre_checkout_query_id: pcq.id,
      ok,
      ...(ok ? {} : { error_message: "To'lovni qayta urinib ko'ring" }),
    });
    return;
  }

  const msg = update.message;
  if (!msg) return;

  if (msg.successful_payment) {
    await onPaid(env, msg);
    return;
  }

  const text = msg.text?.trim() ?? "";
  if (text.startsWith("/start")) {
    const param = text.split(/\s+/)[1];
    const isFriend = param?.startsWith("r_");
    await tg(env.BOT_TOKEN, "sendMessage", {
      chat_id: msg.chat.id,
      text: isFriend
        ? "Do'stingiz 2027-yil haqida 10 ta savolga javob berdi. Siz uni qanchalik bilasiz? Qancha ko'p topsangiz, shuncha baland uchasiz 🚀"
        : "Kelajagim 2027 🚀\n\n2027-yilingiz haqida 10 ta savolga javob bering. Do'stlaringiz taxmin qiladi: kim ko'proq topsa, raketangizda shuncha baland uchadi.",
      reply_markup: {
        inline_keyboard: [[{ text: isFriend ? "O'ynash" : "Raketamni yaratish", url: appLink(env.BOT_USERNAME, env.APP_SHORT_NAME, param) }]],
      },
    });
    return;
  }

  if (isAdmin(env, msg.from?.id)) await onAdmin(env, msg.chat.id, text);
}

async function onPaid(env: Env, msg: Message) {
  const sp = msg.successful_payment!;
  const p = parsePayload(sp.invoice_payload);
  if (!p) return;
  const ins = await env.DB.prepare("INSERT OR IGNORE INTO payments (tg_id, target, stars, charge_id) VALUES (?, ?, ?, ?)")
    .bind(p.user, `${p.kind}:${p.target}`, sp.total_amount, sp.telegram_payment_charge_id)
    .run();
  if (!ins.meta.changes) return;

  if (p.kind === "all") {
    await env.DB.prepare(
      "UPDATE attempts SET revealed = 1 WHERE rocket_code = ? AND rocket_code IN (SELECT code FROM rockets WHERE owner_tg_id = ?)",
    )
      .bind(p.target, p.user)
      .run();
  } else {
    await env.DB.prepare(
      "UPDATE attempts SET revealed = 1 WHERE id = ? AND rocket_code IN (SELECT code FROM rockets WHERE owner_tg_id = ?)",
    )
      .bind(Number(p.target), p.user)
      .run();
  }
  await tg(env.BOT_TOKEN, "sendMessage", {
    chat_id: msg.chat.id,
    text: "Tayyor ✨ Tilak muallifi ochildi.",
    reply_markup: { inline_keyboard: [[{ text: "Ko'rish", url: appLink(env.BOT_USERNAME, env.APP_SHORT_NAME, "me") }]] },
  });
}

// Admin commands:
// /sponsor_add <@channel|-100id> <url> <title...>
// /sponsor_off <@channel|-100id>
// /sponsors
// /stats
async function onAdmin(env: Env, chatId: number, text: string) {
  const [cmd, ...args] = text.split(/\s+/);
  const reply = (t: string) => tg(env.BOT_TOKEN, "sendMessage", { chat_id: chatId, text: t, link_preview_options: { is_disabled: true } });

  if (cmd === "/sponsor_add" && args.length >= 3) {
    const [channel, url, ...title] = args;
    await env.DB.prepare(
      "INSERT INTO sponsors (channel_id, url, title, active) VALUES (?, ?, ?, 1) ON CONFLICT(channel_id) DO UPDATE SET url = excluded.url, title = excluded.title, active = 1",
    )
      .bind(channel, url, title.join(" "))
      .run();
    await reply(`Qo'shildi: ${channel}. Bot shu kanalda admin bo'lishi shart.`);
  } else if (cmd === "/sponsor_off" && args[0]) {
    await env.DB.prepare("UPDATE sponsors SET active = 0 WHERE channel_id = ?").bind(args[0]).run();
    await reply(`O'chirildi: ${args[0]}`);
  } else if (cmd === "/sponsors") {
    const { results } = await env.DB.prepare("SELECT * FROM sponsors").all<{ channel_id: string; title: string; active: number }>();
    await reply(results.length ? results.map((s) => `${s.active ? "✅" : "⛔"} ${s.channel_id} ${s.title}`).join("\n") : "Homiy yo'q");
  } else if (cmd === "/stats") {
    const q = async (sql: string) => ((await env.DB.prepare(sql).first<{ n: number }>())?.n ?? 0);
    const [users, rockets, attempts, stars] = await Promise.all([
      q("SELECT COUNT(*) AS n FROM users"),
      q("SELECT COUNT(*) AS n FROM rockets"),
      q("SELECT COUNT(*) AS n FROM attempts"),
      q("SELECT COALESCE(SUM(stars), 0) AS n FROM payments"),
    ]);
    await reply(`Foydalanuvchi: ${users}\nRaketa: ${rockets}\nO'yin: ${attempts}\nStars: ${stars}`);
  }
}
