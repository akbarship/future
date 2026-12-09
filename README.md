# Mahallam

A Telegram Mini App and bot. The owner answers 10 questions about themself. Friends guess the answers, and the more they get right, the closer they live to the owner in a hand-drawn mahalla. Each friend leaves a wish. Wishes open once 3 neighbours have moved in (the choyxona opens). The owner can buy mahalla skins for Telegram Stars.

Stack: Vite + React (Cloudflare Pages), a Hono API in Pages Functions, D1, and R2.

## Layout

```
web/src/         Mini App
  pages/         Create, Play, Dashboard
  scene/         hand-built SVG mahalla: MahallaScene, House, Milestone, palettes (skins)
  components/    Icon, Loading, ShareActions
  lib/           api client, Telegram WebApp wrapper, story card (canvas)
server/          API (app.ts), bot webhook (bot.ts), initData auth, Telegram client, create-body validation
functions/api/   Pages Functions entry, forwards /api/* to server/app.ts
shared/          brand/season, question pool, scoring and tiers, milestones, skins, moderation (client and server)
migrations/      D1 schema
tests/           vitest unit tests
```

## Rules in one place

| What | Where |
| --- | --- |
| Product name, active season | `shared/brand.ts` |
| 62 questions (7 "who I am" + 3 season are dealt) | `shared/questions.ts` |
| Score tiers: 9–10 nextdoor, 7–8 street, 4–6 mahalla, 0–3 far | `shared/score.ts` |
| Milestones: choyxona 3, novvoyxona 7, bozor 15, maydon 30 | `shared/mahalla.ts` |
| Skins and prices in Stars | `shared/skins.ts`, drawing side in `web/src/scene/palettes.ts` |

## Local dev

```bash
npm install
npm run db:migrate:local
npm run dev            # builds, then serves on http://localhost:8788
```

- `http://localhost:8788/?dev=1&name=Akbar` acts as user 1.
- `http://localhost:8788/?dev=2&name=Ali&startapp=m_<code>` plays user 1's mahalla as user 2.
- `?dev=` works only because `.dev.vars` sets `DEV_AUTH=1`. Production never sets it.
- With `?dev`, the console has `window.__drawCard(spec)`, which returns the story card as a PNG blob.

To start from an empty local database, delete `.wrangler/state` and run `npm run db:migrate:local` again.

```bash
npm test
npm run typecheck
```

## Deploy (first time)

1. In @BotFather, run `/newbot`, then `/newapp` to create the Mini App (for example with the short name `app`). Put the bot username and the short name in `BOT_USERNAME` and `APP_SHORT_NAME` in `wrangler.toml`.
2. Log in to Cloudflare (the account needs Workers Paid):
   ```bash
   npx wrangler login
   ```
3. Create the database, then paste the printed `database_id` into `wrangler.toml`. It replaces the zero placeholder.
   ```bash
   npx wrangler d1 create mahallam
   ```
4. Create the R2 bucket, then apply the migrations to the remote database:
   ```bash
   npx wrangler r2 bucket create mahallam-cards
   npm run db:migrate:remote
   ```
5. Deploy. This creates the Pages project `mahallam`.
   ```bash
   npm run deploy
   ```
6. Set the secrets. `WEBHOOK_SECRET` is any long random string. `ADMIN_IDS` is a comma-separated list of Telegram user ids.
   ```bash
   npx wrangler pages secret put BOT_TOKEN
   npx wrangler pages secret put WEBHOOK_SECRET
   npx wrangler pages secret put ADMIN_IDS
   ```
   Then run `npm run deploy` again so the secrets apply.
7. In BotFather, set the Mini App URL to the Pages URL.
8. Open `https://<your-pages-domain>/api/admin/setup?key=<WEBHOOK_SECRET>` once. It sets the webhook, the bot commands and the menu button.

## Admin (send to the bot from an ADMIN_IDS account)

- `/admin` replies with a button that opens the admin panel (`startapp=admin`). It shows growth, the funnel, mahallas, reports, users (ban), payments (Stars refund) and sponsors. Only `ADMIN_IDS` get in; everyone else sees their normal screen.
- `/sponsor_add @channel https://t.me/channel Channel title` adds a required channel. The bot must be an admin in that channel.
- `/sponsor_off @channel`
- `/sponsors`
- `/stats` shows users, mahallas, plays and the Stars earned.

`/api/admin/stats?key=<WEBHOOK_SECRET>` returns the owner-answer percentages for every pool question. These are the numbers for the "Statistika" reels.

## Money

- **Skins:** Klassik is free. Samarqand, Buxoro, Xiva and Atlas cost 50⭐ each. Everyone who opens the mahalla sees the skin the owner picked.
  - `POST /api/skin` applies a free or owned skin, or returns a Stars invoice link.
  - The bot's `successful_payment` handler records the payment, grants the skin and applies it.
  - `payments.provider` leaves room for a second provider (aniqpay.uz).
- **Sponsor gate:** friends must join the active sponsor channels before they can play. Launch with none. If the bot is not an admin in a channel, the check lets users through, so a bad setup never blocks anyone.

## Known limits

- Any signed-in user can upload story cards up to 2 MB. Add a rate limit if R2 usage grows.
- Owner pushes go straight to the Bot API (about 30 messages/sec per bot). Add a queue before a big launch.
- Sponsor membership is checked live on every gate check and play. Add a cache before you turn sponsors on.
