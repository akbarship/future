# Mahallam — project notes and handoff

Telegram Mini App and bot for the Uzbek market. Formerly "Kelajagim 2027" (rocket + "Bashorat opa"); rebuilt on 2026-12-09 as **Mahallam**.
Goal: go viral before New Year 2027 and make money (Telegram Stars now, aniqpay.uz later, paid sponsor channels).
Repo: https://github.com/akbarship/future (branch `main`). Setup and admin commands: `README.md`.

## Why the rebuild (decided with the user, 2026-12-09)

- "Bashorat" (fortune-telling) is not acceptable in Islam. All fortune-telling wording, the 🔮 and the Bashorat opa mascot are gone. Never bring them back, including in the Instagram series.
- A live competitor, "Archa" (@archa_ai), runs the same mechanic with a New Year tree. Keep its psychology (an empty thing friends fill, a near goal, a locked reward) but never its look: no tree, no Santa, no copied screens.
- The brand is evergreen. Themes come as seasons on the same engine. The current season is winter / 2027 (`shared/brand.ts`).

## Product

- **Owner** answers 10 questions about themself. They are dealt at random: 7 "who I am" + 3 season questions from a pool of 62 (`shared/questions.ts`).
  - Each question has a "Boshqa savol" swap button (same group, never repeats).
  - An "O'z savolim" link replaces that slot with a custom question (max 3; existing moderation in `shared/moderation.ts`).
  - No typing is required anywhere in onboarding.
- The owner gets a link `t.me/<bot>/<short>?startapp=m_<code>`.
- **Friend** opens the link, passes the sponsor gate (launch with no sponsors), guesses the owner's answers, writes a wish, sees a per-question reveal, then their house lands in the owner's mahalla.
- **Score decides how close the friend lives** (`shared/score.ts`):
  - 9–10 `nextdoor` "Devor-darmiyon qo'shni" (front row)
  - 7–8 `street` "Ko'chadosh"
  - 4–6 `mahalla` "Mahalladosh"
  - 0–3 `far` "Narigi mahalladan" (far hill)
- **Milestones** (`shared/mahalla.ts`): Choyxona at 3 neighbours, Novvoyxona at 7, Bozor at 15, Maydon at 30. Unbuilt ones show as dashed outlines with a counter.
- **Wishes** are locked until the choyxona opens (3 neighbours), enforced by the server. Once open they show **with the author's name**.
- **Money: skins, not author reveal.** The user removed the paid wish-author reveal. Instead the owner buys a mahalla skin for Stars (`shared/skins.ts`):
  - Klassik is free; Samarqand, Buxoro, Xiva and Atlas cost 50⭐ each.
  - Everyone who opens the mahalla sees the chosen skin.
  - Flow: `POST /api/skin` applies a free or owned skin, else returns a `createInvoiceLink` link. The bot's `successful_payment` writes `payments`, `skins_owned`, sets `mahallas.skin`.
  - `payments` has a `provider` column ('stars'), so aniqpay.uz can be added later without a schema change.
- **Bot**: `/start` (deep link `m_`), push to the owner after each play ("Ali mahallangizga ko'chib keldi: 8/10, ko'chadosh." plus a choyxona hint), Stars `pre_checkout_query` / `successful_payment`, admin `/sponsor_add`, `/sponsor_off`, `/sponsors`, `/stats`.
- **Story card**: 1080×1920 canvas. The mahalla scene is rendered with `renderToStaticMarkup` to an SVG image and painted under the text (no photos, so the canvas stays exportable). Uploaded to R2, served at `/api/card/:id`.

## Visual direction (no "AI slop")

- The whole scene is **hand-built SVG in code**, with no generated raster images.
  - `web/src/scene/House.tsx`: parametric house (wall, roof type flat/gable/ayvon, door, windows, snow), seeded per neighbour so it is stable.
  - `Milestone.tsx`: choyxona with so'ri, novvoyxona with tandir, bozor with arcade and awnings, maydon with basin and lamps.
  - `MahallaScene.tsx`: night sky, horizon silhouette per skin, four rows with depth haze, the owner's hovli with a carved gate and lights, snowfall, "+N" overflow chips, empty plots.
  - `palettes.ts`: the drawing side of each skin.
- Palette: indigo night, Samarkand turquoise, clay ochre, pomegranate red, lamp amber, snow white.
- No emoji as artwork. Icons come from `web/src/components/Icon.tsx` (one stroke set).
- Fonts: Unbounded (display) and Manrope (body), loaded in `web/index.html`.
- The `impeccable` skill was used only for its quality floor. Its formal new-work flow (PRODUCT.md, concept-seed, direction contract) was **not** run.

## Architecture

- `web/` Vite + React + TS Mini App.
  - Pages: `Create.tsx`, `Play.tsx`, `Dashboard.tsx`. Shared components: `Icon`, `Loading`, `ShareActions`.
  - Scene kit: `web/src/scene/`.
  - `lib/tg.ts` wraps `window.Telegram.WebApp` and is safe outside Telegram.
- `server/app.ts` is the Hono API under `/api`:
  - routes: `/me`, `POST /mahalla`, `GET /mahalla/:code`, `POST /mahalla/:code/attempt`, `POST /mahalla/:code/report`, `GET /me/mahalla`, `POST /skin`, `POST /card`, `GET /gate`
  - admin routes: `/admin/setup`, `/admin/stats`
- Other server files:
  - `server/bot.ts`: the webhook handler
  - `server/auth.ts`: the initData HMAC check
  - `server/telegram.ts`: plain-fetch Bot API client
  - `server/mahallaInput.ts`: create-body validation
- `functions/api/[[route]].ts`: the Pages Functions entry.
- `shared/` (client and server): `brand.ts`, `questions.ts`, `score.ts`, `mahalla.ts`, `skins.ts`, `moderation.ts`.
- D1 schema: `migrations/0001_init.sql`, edited in place because nothing is deployed yet. Tables: `users`, `mahallas`, `attempts`, `skins_owned`, `payments`, `sponsors`, `reports`.
- Scoring is server-side only. The owner's answers never reach a friend before the friend submits. A friend sees other neighbours only as anonymous counts (`crowd`); names are shown only to the owner.
- Two already-approved fixes are done:
  - The `users` upsert runs only in `/me`, with `INSERT OR IGNORE` before inserts.
  - Telegram send failures are swallowed (`say()` in `bot.ts`; push in `waitUntil` with `.catch`).

## Status (end of 2026-12-09)

**Live:** https://mahallam.pages.dev. Bot `@mmahallam_bot`, Mini App short name `mahallam`.
- Cloudflare resources: Pages project `mahallam`, D1 `mahallam` (`ad7dd1b2-…`), R2 `mahallam-cards`.
- Secrets `BOT_TOKEN`, `WEBHOOK_SECRET` and `ADMIN_IDS` are set by the user.
- The old `kelajagim` D1 and Pages project are untouched; leave them alone.

**Code on `main` (pushed):**
- `7b79f75` is the Mahallam rebuild.
- `eac1f28` is the wrangler config.
- `e25696c` is dashboard v2.

**Dashboard v2:**
- The owner dashboard is a full-screen scene with a draggable bottom sheet (`web/src/components/Sheet.tsx`). It handles touch, mouse, a pull-down from the top, the Telegram BackButton and Escape.
- The peek shows the title, the milestone, "Do'stlarni chaqirish" and 4 tiles: Story, Qo'shnilar, Tilaklar, Ko'rinish.
- The open sheet has 3 tabs: Qo'shnilar (with fikr), Tilaklar and Ulashish.
- **Skin preview:** Ko'rinish shows the picked skin live on the scene before the owner applies or pays.
- `initTelegram` calls `disableVerticalSwipes` (7.7+).

**Checks:** typecheck is clean, 28 tests pass, the build has no warnings, and the impeccable detector reports nothing.

**Scene capacity:** 22 neighbour houses are drawn (`ROW_CAPACITY` 4/5/6/7); the rest show as "+N" chips per row. The number of neighbours stored is unlimited.

**Local dev:** `node scripts/seed-local.mjs` seeds owners 1000/1002/1003/1012/1040 with 0/2/3/12/40 neighbours. See `README.md` for the rest.

**Migrations are append-only now:** `0001_init.sql` is applied remotely. Never edit it; add `0002_…`.

**Admin panel (built 2026-12-09, not committed or deployed yet):**
- Open it with `startapp=admin` or the bot's `/admin` (admins only; not in the command menu). The server checks `ADMIN_IDS` on every `/api/admin/*` call.
- Code:
  - `server/admin.ts`: the Hono sub-app, mounted after the auth middleware.
  - `server/access.ts`: `isAdmin`, `isBanned`, `parseSearch`.
  - `server/db.ts`: admin SQL, `setQuestionHidden`, refund statements, sponsors.
  - `web/src/pages/Admin.tsx` + `web/src/pages/admin/*`.
- Tabs: Umumiy, Mahallalar, Shikoyatlar, Foydalanuvchilar, To'lovlar, Homiylar. Mahalla and user detail open as a drill-down.
- Behaviour:
  - Hiding or showing a custom question (admin or 3-report auto-hide) recalculates stored `score10`/`tier`. Showing it also clears its reports.
  - Bans block create, play, report, card, skin and `pre_checkout_query`. Admins cannot be banned.
  - Refund calls `refundStarPayment`, then marks `refunded_at` and takes the skin back. Stars totals exclude refunds.
  - Every admin action is written to `admin_actions`.
- Migration `0002_admin.sql` is applied **locally only**. Run `npm run db:migrate:remote` before deploying.
- Local admin: `.dev.vars` `ADMIN_IDS` is empty. Use `npx wrangler pages dev --binding ADMIN_IDS=777`, then open `?dev=777&name=Admin&startapp=admin`.
- Not yet tested: a real refund (needs a real Stars payment on the phone) and the Telegram `showConfirm` dialog.

## Left to do (in this order)

1. **Admin panel:** the user reviews it and proofreads its Uzbek UI strings. Then commit, run the remote migration, deploy, and test a real refund on the phone.
2. **Launch checks:**
   1. Phone test with a second Telegram account:
      - create a mahalla, the friend plays, the owner gets the push, the dashboard updates;
      - the sheet drag does not close the app, and the BackButton works;
      - skin preview, then buy with real Stars;
      - Telegram story, and saving the Instagram image.
   2. **The user proofreads** the Uzbek: the 62 questions, tier and milestone names, bot texts and UI texts. This includes the dashboard v2 strings "Ko'rinish", "Ulashish", "Qo'yish", "Bepul", "Sizda", "ga olish" and "Mahallangizni ochgan hamma shunday ko'radi."
   3. Confirm the Cloudflare account is on **Workers Paid**. The free plan caps at 100k requests a day.
3. Launch with **no** sponsor channels.

## Known limits / after launch (each plan-first)

1. **Push queue.** Cloudflare Queues with a consumer Worker in `workers/push/`, ≤25 messages/sec, retry on 429.
2. **Sponsor membership cache** before enabling sponsors.
3. **`server/db.ts`** for all SQL. Started: the admin SQL lives there; the older routes in `app.ts` still use inline SQL.
4. **Nightly D1 backup** (GitHub Action with `wrangler d1 export`).
5. **R2 lifecycle:** delete `cards/` after 30 days.
6. **Rate limit `POST /api/card`.**
7. ~~Recalculate stored `score10` when a custom question is hidden after reports.~~ Done with the admin panel (`setQuestionHidden`).
8. **aniqpay.uz** as a second payment provider for skins.
9. **More seasons:** Ramadan / Hayit (around Feb 2027), Navruz.
10. **Zoom and pan** for very large mahallas.
11. **A named mascot** for the Instagram series. Candidate: a warm "mahalla oqsoqoli". It must have no fortune-telling.

## Scale notes

- On Workers Paid, 100k daily users is about 1M requests/day, roughly $10–20/month.
- D1 caps at 10GB per database. Past that, move to Postgres through Hyperdrive and keep the Workers code.
- Telegram allows about 30 messages/sec per bot, so the push queue is the first scaling fix.

## Instagram series (after launch)

- AI-generated only: the user cannot film people.
- Pipeline:
  - `uzbek-script-writer` for scripts
  - Promptloom for images. It costs money: show the estimate and get a yes first.
  - `media-use` for voice
  - `hyperframes` / `montaj` for animation
- Formats: short reels about "who knows you best" and mahalla stats (`/api/admin/stats`), carousels, story polls with a link sticker.
- **No fortune-telling formats.** The old "Fol ochamiz" format is dropped.

## Conventions and user preferences

- Plan before coding; wait for approval. The items in "Left to do" are already approved.
- Talk to the user in English. App UI and bot texts are Uzbek (Latin) and use **"siz"**, not "sen".
- Question tone:
  - friend-talk, short, a bit of self-irony
  - at most one joke option per question
  - no romance-about-friends, no guilt trips, no emoji spam
- The user checks the final Uzbek wording.
- Commit or push only when the user asks.
