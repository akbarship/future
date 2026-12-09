# Handoff: Mahallam admin panel

Read `CLAUDE.md` first. This file is the brief for the next feature only.

**Process rule from the user:** plan first. Enter plan mode, present a plan built from this brief (change it where the code says otherwise), and wait for approval before writing code. Talk to the user in English. UI text is Uzbek Latin and uses "siz".

## Why

Today the only admin tools are bot commands (`/stats`, `/sponsors`, `/sponsor_add`, `/sponsor_off`) and a JSON URL (`/api/admin/stats?key=<WEBHOOK_SECRET>`). The owner cannot:
- see growth or the funnel;
- look up a mahalla or a user;
- moderate custom questions or wishes;
- ban an abuser;
- refund a Stars payment.

Anything beyond counts needs raw SQL through wrangler. Before launch the user wants a real panel they can use from their phone.

## Recommended shape

**Inside the same Mini App, not a separate site.**
- Open it with `startapp=admin`. Add a bot command `/admin` that replies with a button to `appLink(BOT_USERNAME, APP_SHORT_NAME, "admin")`, for admins only.
- Auth is the normal Telegram initData check, plus the caller's id in `ADMIN_IDS`. There is no key in the URL and no new secret.
- Non-admins who open `startapp=admin` get their normal screen. The API returns 403.

## Screens (one page, `web/src/pages/Admin.tsx`, tabs)

1. **Umumiy (overview)**
   - Totals: users, mahallas, plays, Stars earned.
   - The same figures for today and for 7 days. `created_at` exists on every table.
   - Funnel: users → made a mahalla → ≥1 neighbour → ≥3 (choyxona) → bought a skin.
   - Skins sold, by skin.
   - The existing question-answer stats (from `/admin/stats`) as a table.
2. **Mahallalar**
   - Newest first, with search by code, owner name, @username or tg id.
   - Each row shows owner, neighbour count, skin and date.
   - **Detail:**
     - questions (custom ones marked; hidden ones marked);
     - neighbours with score and tier;
     - wishes with author;
     - reports per slot.
   - **Actions:** hide or unhide a custom question, hide a wish.
3. **Shikoyatlar (reports queue)**
   - Custom questions with ≥1 report, the most reported first, auto-hidden ones marked.
   - Actions: hide, unhide, dismiss.
4. **Foydalanuvchilar (users)**
   - Search, profile, their mahalla, their plays, their payments.
   - Action: ban or unban. A banned user cannot create a mahalla, play, upload a card or buy.
5. **To'lovlar (payments)**
   - The list of payments.
   - Action: **refund**. Call Bot API `refundStarPayment(user_id, telegram_payment_charge_id)`, delete the `skins_owned` row, and set `mahallas.skin` back to `klassik` if that skin was active. Mark the payment refunded.
6. **Homiylar (sponsors)**
   - List, add and toggle. This is the same as the bot commands; reuse the SQL from `server/bot.ts` `onAdmin`.

Out of scope for v1:
- **Broadcast messages:** they need the push queue first (known limit #1 in CLAUDE.md, about 30 messages/sec per bot).
- **Editing questions:** they live in code.

## Server

- **Admin guard:** move `isAdmin(env, id)` from `server/bot.ts` into a shared server helper and use it in both places. Add `/api/admin/*` routes **after** the auth middleware in `server/app.ts`. Today `/admin/setup` and `/admin/stats` are registered *before* it and use `?key=`.
  - Keep `/admin/setup` as it is.
  - Serve the stats data from the new guarded route as well. The old key URL can stay for the reels workflow.
- **`/me`:** add `isAdmin: boolean`, so the client can route `startapp=admin`.
- **Bans:** check them in `POST /mahalla`, `POST /mahalla/:code/attempt`, `POST /card` and `POST /skin`.
- **Hidden wishes:** drop them from `/me/mahalla` and from the push text.
- **Hide or unhide a custom question:** recalculate the stored `score10` and `tier` of that mahalla's attempts.
  - This also closes known limit #7.
  - Add a pure function in `shared/score.ts`, for example `rescore(answers, guesses, hidden)`, and unit-test it. It probably wraps `scoreAttempt`.
- **Audit log:** write every admin action to an `admin_actions` table.
- **SQL:** consider starting `server/db.ts` now (known limit #3). The admin routes add a lot of SQL.

## Database: append-only from now on

`migrations/0001_init.sql` **is applied to the remote D1** (`mahallam`, id `ad7dd1b2-d06f-4b75-8769-6f302bf52358`). Never edit it again. Add `migrations/0002_admin.sql`:

```sql
ALTER TABLE users ADD COLUMN banned INTEGER NOT NULL DEFAULT 0;
ALTER TABLE attempts ADD COLUMN wish_hidden INTEGER NOT NULL DEFAULT 0;
ALTER TABLE payments ADD COLUMN refunded_at INTEGER;
CREATE TABLE admin_actions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  admin_tg_id INTEGER NOT NULL,
  action TEXT NOT NULL,          -- e.g. 'ban', 'hide_question', 'refund'
  target TEXT NOT NULL,          -- e.g. 'user:123', 'mahalla:abc:3', 'payment:<charge_id>'
  created_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX mahallas_created ON mahallas(created_at DESC);
CREATE INDEX attempts_created ON attempts(created_at DESC);
```

Apply it with `npm run db:migrate:local`, then `npm run db:migrate:remote` when you deploy.

## Web

- **Routing:** in `web/src/App.tsx`, `startParam() === "admin" && me.isAdmin` shows `Admin`.
- **Styling:** reuse the existing classes in `web/src/styles.css` (`page`, `tabs`/`tab`, `rows`/`row-item`, `section`, `btn-*`, `goal`, `locked`, `wish`, `error`, `hint`). Use the dark palette tokens. No new fonts or emoji.
- **Confirmations:** ask before destructive actions (ban, refund). A Telegram `showConfirm` wrapper in `web/src/lib/tg.ts` works, with `window.confirm` as the browser fallback.
- **API client:** add typed `api.admin.*` calls in `web/src/lib/api.ts`.

## Verification

- `npm run typecheck`, `npm test` (28 tests now; add tests for `rescore` and the admin guard), `npm run build` with no warnings.
- Local data:
  1. Delete `.wrangler/state`.
  2. `npm run db:migrate:local`.
  3. `npm run dev`.
  4. `node scripts/seed-local.mjs`.
- Seeded owners are 1000/1002/1003/1012/1040 with 0/2/3/12/40 neighbours. Mahalla 1040 has one custom question in slot 9.
- For local admin access, `.dev.vars` `ADMIN_IDS` must include the dev id you use, e.g. `?dev=1&name=Admin&startapp=admin`. Check this file's keys, never print its values.
- Screenshots: headless Chrome is `/usr/bin/google-chrome`, at 390×844, through a small CDP script. The last session's `dash.mjs` and `shoot.mjs` were in a temporary scratchpad and are gone; rewrite a small one. Do one fix round and one confirm round.
- Test a refund only with a real test payment on the user's phone, after the user agrees.
- **Deploy:** only when the user asks. Branch first, fast-forward `main`, push, then `npm run deploy` from `main`.
