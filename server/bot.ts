import type { Env } from "./app";
import { APP_NAME } from "../shared/brand";
import { getSkin } from "../shared/skins";
import { appLink, tg } from "./telegram";
import { isAdmin, isBanned } from "./access";
import { listSponsors, setSponsorActive, upsertSponsor } from "./db";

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

// payload shape: "skin:<skinId>:<userId>"
function parsePayload(p: string) {
  const [kind, target, user] = p.split(":");
  const skin = kind === "skin" && target ? getSkin(target) : undefined;
  if (!skin || skin.price === 0 || !user) return null;
  return { skin, user: Number(user) } as const;
}

/** Sends a chat message and never throws: a failed Telegram call must not undo work already saved. */
async function say(env: Env, params: Record<string, unknown>): Promise<void> {
  try {
    await tg(env.BOT_TOKEN, "sendMessage", params);
  } catch (e) {
    console.error("sendMessage", e);
  }
}

export async function handleUpdate(env: Env, update: Update): Promise<void> {
  const pcq = update.pre_checkout_query;
  if (pcq) {
    const p = parsePayload(pcq.invoice_payload);
    // A banned user may still hold an invoice link made before the ban: refuse it here.
    const ok = !!p && p.user === pcq.from.id && pcq.total_amount === p.skin.price && !(await isBanned(env.DB, pcq.from.id));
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
    const isFriend = param?.startsWith("m_");
    await say(env, {
      chat_id: msg.chat.id,
      text: isFriend
        ? "👋 Assalomu alaykum!\n\nDo'stingiz sizni mahallasiga chaqiryapti 🏡\nU o'zi haqida 10 ta savolga javob berdi. Uni qanchalik bilasiz? 🤔\nQancha ko'p topsangiz, shuncha yaqin qo'shni bo'lasiz 🤝💛"
        : `🏡 ${APP_NAME}\n\nAssalomu alaykum! 😊\nO'zingiz haqingizda 10 ta savolga javob bering ✍️ Do'stlaringiz taxmin qiladi: kim ko'proq topsa, mahallangizda sizga shuncha yaqin yashaydi 🤝\n\nKeling, mahallangizni quramiz 💛`,
      reply_markup: {
        inline_keyboard: [[{ text: isFriend ? "🚪 Mahallaga kirish" : "🏡 Mahallamni qurish", url: appLink(env.BOT_USERNAME, env.APP_SHORT_NAME, param) }]],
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
  const ins = await env.DB.prepare("INSERT OR IGNORE INTO payments (tg_id, target, provider, amount, charge_id) VALUES (?, ?, 'stars', ?, ?)")
    .bind(p.user, `skin:${p.skin.id}`, sp.total_amount, sp.telegram_payment_charge_id)
    .run();
  if (!ins.meta.changes) return; // Telegram repeated the update: already handled

  await env.DB.prepare("INSERT OR IGNORE INTO skins_owned (tg_id, skin) VALUES (?, ?)").bind(p.user, p.skin.id).run();
  await env.DB.prepare("UPDATE mahallas SET skin = ? WHERE owner_tg_id = ?").bind(p.skin.id, p.user).run();

  await say(env, {
    chat_id: msg.chat.id,
    text: `🎉 Tayyor! Mahallangiz endi "${p.skin.label}" uslubida ✨\nMahallangizni ochgan hamma shunday ko'radi 😊`,
    reply_markup: { inline_keyboard: [[{ text: "👀 Ko'rish", url: appLink(env.BOT_USERNAME, env.APP_SHORT_NAME, "me") }]] },
  });
}

// Admin commands:
// /admin  (opens the admin panel in the Mini App)
// /sponsor_add <@channel|-100id> <url> <title...>
// /sponsor_off <@channel|-100id>
// /sponsors
// /stats
async function onAdmin(env: Env, chatId: number, text: string) {
  const [cmd, ...args] = text.split(/\s+/);
  const reply = (t: string) => say(env, { chat_id: chatId, text: t, link_preview_options: { is_disabled: true } });

  if (cmd === "/admin") {
    await say(env, {
      chat_id: chatId,
      text: "Admin panel",
      reply_markup: { inline_keyboard: [[{ text: "Ochish", url: appLink(env.BOT_USERNAME, env.APP_SHORT_NAME, "admin") }]] },
    });
  } else if (cmd === "/sponsor_add" && args.length >= 3) {
    const [channel, url, ...title] = args;
    await upsertSponsor(env.DB, channel, url, title.join(" ")).run();
    await reply(`Qo'shildi: ${channel}. Bot shu kanalda admin bo'lishi shart.`);
  } else if (cmd === "/sponsor_off" && args[0]) {
    await setSponsorActive(env.DB, args[0], false).run();
    await reply(`O'chirildi: ${args[0]}`);
  } else if (cmd === "/sponsors") {
    const results = await listSponsors(env.DB);
    await reply(results.length ? results.map((s) => `${s.active ? "✅" : "⛔"} ${s.channel_id} ${s.title}`).join("\n") : "Homiy yo'q");
  } else if (cmd === "/stats") {
    const q = async (sql: string) => ((await env.DB.prepare(sql).first<{ n: number }>())?.n ?? 0);
    const [users, mahallas, attempts, stars] = await Promise.all([
      q("SELECT COUNT(*) AS n FROM users"),
      q("SELECT COUNT(*) AS n FROM mahallas"),
      q("SELECT COUNT(*) AS n FROM attempts"),
      q("SELECT COALESCE(SUM(amount), 0) AS n FROM payments WHERE provider = 'stars' AND refunded_at IS NULL"),
    ]);
    await reply(`Foydalanuvchi: ${users}\nMahalla: ${mahallas}\nO'yin: ${attempts}\nStars: ${stars}`);
  }
}
