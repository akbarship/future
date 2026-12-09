# Kelajagim 2027

Telegram Mini App. The owner answers 10 questions about their 2027. Friends guess the answers; the more they get right, the higher they fly on the owner's rocket. Each friend leaves an anonymous wish, and the owner can pay Telegram Stars to see who wrote it.

Stack: Vite + React (Cloudflare Pages), Hono API in Pages Functions, D1, R2.

## Layout

```
web/src/         Mini App (pages: Create, Play, Dashboard)
server/          API (app.ts), bot webhook (bot.ts), initData auth, Telegram client
functions/api/   Pages Functions entry, forwards /api/* to server/app.ts
shared/          questions pool, scoring + verdict, moderation (used by client and server)
migrations/      D1 schema
tests/           vitest unit tests
```

## Local dev

```bash
npm install
npx wrangler d1 migrations apply kelajagim --local
npm run dev
```

Open `http://localhost:8788/?dev=1&name=Akbar` to act as user 1.
Open `http://localhost:8788/?dev=2&name=Ali&startapp=r_<code>` to play someone's rocket as user 2.
`?dev=` only works because `.dev.vars` sets `DEV_AUTH=1`. Production never sets it.

```bash
npm test
npm run typecheck
```

## Deploy (first time)

1. Create the bot in @BotFather: `/newbot`. Then `/newapp` to create the Mini App with short name `app`, and set its URL to your Pages URL (you get it in step 5).
   If you pick another bot username or app short name, update `BOT_USERNAME` / `APP_SHORT_NAME` in `wrangler.toml`.
2. Log in to Cloudflare:
   ```bash
   npx wrangler login
   ```
3. Create the database, then paste the printed `database_id` into `wrangler.toml`:
   ```bash
   npx wrangler d1 create kelajagim
   ```
4. Create the R2 bucket, then apply the migrations to the remote database:
   ```bash
   npx wrangler r2 bucket create kelajagim-cards
   npm run db:migrate:remote
   ```
5. Deploy:
   ```bash
   npm run deploy
   ```
6. Set the secrets. `WEBHOOK_SECRET` is any long random string. `ADMIN_IDS` is your Telegram user id.
   ```bash
   npx wrangler pages secret put BOT_TOKEN
   npx wrangler pages secret put WEBHOOK_SECRET
   npx wrangler pages secret put ADMIN_IDS
   ```
   Then run `npm run deploy` again so the secrets apply.
7. Open `https://<your-pages-domain>/api/admin/setup?key=<WEBHOOK_SECRET>` once. It sets the webhook, the bot commands and the menu button.

## Admin (send to the bot from an ADMIN_IDS account)

- `/sponsor_add @channel https://t.me/channel Channel title`: adds a required channel. The bot must be an admin in that channel.
- `/sponsor_off @channel`
- `/sponsors`
- `/stats`: users, rockets, plays and Stars earned

`/api/admin/stats?key=<WEBHOOK_SECRET>` returns the owner-answer percentages for every pool question. These are the numbers for the "Statistika" reels.

## Money

- Stars: 25⭐ reveals one wish author, 75⭐ reveals all current authors (`server/config.ts`).
- Sponsor gate: friends must join the active sponsor channels before they can play. If the bot is not admin in a channel, the check fails open so users are never blocked.

## Known limits (v1)

- If a custom question is hidden after 3 reports, the stored scores on the owner's dashboard keep the old value. The friend's own result view recalculates.
- Any signed-in user can upload story cards up to 2 MB. Add a rate limit if R2 usage grows.
- Bashorat opa in the app is a 🔮 placeholder. Swap it for the character art in `web/src/components/Opa.tsx`.
