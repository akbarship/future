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
- **Bot**: `/start` (deep link `m_`), push to the owner after each play ("🏡 Ali mahallangizga ko'chib keldi! 🎯 8/10 · ko'chadosh" plus a choyxona hint), Stars `pre_checkout_query` / `successful_payment`, admin `/sponsor_add`, `/sponsor_off`, `/sponsors`, `/stats`.
- **Story card**: 1080×1920 canvas. The isometric town is rendered full-bleed with `renderToStaticMarkup(TownSvg)` in card mode (no text, no animation, no photos, so the canvas stays exportable) and painted under the text. `cardView` in `web/src/lib/shareCard.ts` frames the hovli (owner card) or the hovli plus the friend's house (friend card). Uploaded to R2, served at `/api/card/:id`.

## Visual direction (no "AI slop")

- The whole scene is **hand-built SVG in code**, with no generated raster images.
  - The mahalla is an **isometric town map** (2:1 tiles, `TW=40`), like a city builder. Spec: `docs/superpowers/specs/2026-12-09-isometric-mahalla-map-design.md`.
  - `shared/town.ts`: `layoutTown(code, crowd)` is a pure function. The owner's 3×3 hovli sits in the centre; tier bands go outward in rings (nextdoor nearest, far outermost), with a ring road after each band and a lane cross. The four milestone lots sit on the street band's diagonal corners. Every neighbour gets a real plot (no cap). A neighbour's `slot` is their index within their tier by attempt id, so earlier houses never move; the house look is `houseSeed(code, tier, slot)`.
  - `web/src/scene/iso/`: `project.ts` (the projection), `shapes.ts` (plain draw data), `builders.ts` (house with flat/gable/ayvon roof, hovli, milestones with a locked "{n} qo'shni qoldi" chip, trees, lamps, ground motifs, the skin's frame), `buildTown.ts` (depth-sorted draw list), `camera.ts` (fit, clamp, zoom, pan, focus).
  - `TownSvg.tsx`: renders the draw list (sky, stars, ground, items, SMIL walkers, smoke and twinkle). `TownMap.tsx`: the live map with pan, pinch, double-tap and wheel zoom, tap bubbles, LOD under 22px tiles, culling, the friend's arrival glide and marker, and "Mening hovlim" plus +/− controls. `SkinSwatch.tsx`: the skin picker preview.
  - `palettes.ts`: the drawing side of each skin, including `frame` (poplars, domes, fort, citywall, rugs) and `groundMotif`.
- Palette: indigo night, Samarkand turquoise, clay ochre, pomegranate red, lamp amber, snow white.
- No emoji as artwork. Icons come from `web/src/components/Icon.tsx` (one stroke set).
- **Chat texts are warm, with emojis** (user's call, 2026-12-09). This covers bot messages, the push, the share message and the story caption, all in `shared/chat.ts` or `server/bot.ts`.
  - The owner's share message is a first-person invitation: "🏡 Mahallamga kirib ko'ring!"
  - The Mini App UI and the story card canvas stay emoji-free.
  - Never use 🎄 or 🎅 (Archa) or 🔮 (fortune-telling).
- Fonts: Unbounded (display) and Manrope (body), loaded in `web/index.html`.
- The `impeccable` skill was used only for its quality floor. Its formal new-work flow (PRODUCT.md, concept-seed, direction contract) was **not** run.

## Architecture

- `web/` Vite + React + TS Mini App.
  - Pages: `Create.tsx`, `Play.tsx`, `Dashboard.tsx`. Shared components: `Icon`, `Loading`, `ShareActions`.
  - Scene kit: `web/src/scene/` (isometric map: `TownMap`, `TownSvg`, `SkinSwatch`, `iso/`). Layout logic: `shared/town.ts`.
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
- `shared/` (client and server): `brand.ts`, `chat.ts` (share invites, owner push), `questions.ts`, `score.ts`, `mahalla.ts`, `skins.ts`, `moderation.ts`.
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

**Isometric map (2026-12-09, committed, pushed and deployed):** the flat row scene (`MahallaScene`, `House`, `Milestone`, `ROW_CAPACITY`) is replaced by the explorable isometric map on Create (still), Play (live, with the friend's arrival) and Dashboard (live, with controls). The API now returns `slot` on `GET /mahalla/:code`, the attempt POST and `/me/mahalla` friends. Plan: `docs/superpowers/plans/2026-12-09-isometric-mahalla-map.md`.
- A fresh final review (opus) found 0 critical and 2 important issues, both fixed:
  - The moving layer's svg now paints outside its box (`overflow: visible`), so a pan shows no blank strip.
  - Wheel zoom commits 150ms after the last tick (`web/src/scene/iso/settle.ts`), so animations resume.
- Its 8 minors are deferred; see Known limits #12.
- Local mobile-emulation perf with 300 neighbours:
  - CPU 1×: pan ≈ 17.6ms per frame.
  - CPU 4×: pan ≈ 20.4ms per frame.
- Not yet tested on a real phone. The test is in Left to do 2.1.
- `brand/` (logo and banner PNG and SVG) is still untracked: not part of this work, and it was never committed.

**Checks:** typecheck is clean, 76 tests pass (12 files), the build has no warnings, and the impeccable detector reports nothing.

**Scene capacity:** every neighbour gets a plot; the town grows outward in rings. Perf with 300 neighbours in mobile emulation: idle ≈ 18ms and pan ≈ 19ms per frame at CPU 1×. The map pauses animations while it moves and commits the view to React lazily.

**Local dev:** `node scripts/seed-local.mjs [ownerId]` seeds owners 1000/1002/1003/1012/1040/1300 with 0/2/3/12/40/300 neighbours (pass an id to reseed one). See `README.md` for the rest.

**Migrations are append-only now:** `0001_init.sql` is applied remotely. Never edit it; add `0002_…`.

**Admin panel (`ef8e272`, deployed 2026-12-09; `0002_admin.sql` applied remotely):**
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
- Local admin: `.dev.vars` `ADMIN_IDS` is empty. Use `npx wrangler pages dev --binding ADMIN_IDS=777`, then open `?dev=777&name=Admin&startapp=admin`.
- Not yet tested: a real refund (needs a real Stars payment on the phone) and the Telegram `showConfirm` dialog.

## Left to do (in this order)

1. **Admin panel:** the user proofreads its Uzbek UI strings and tests it on the phone: `/admin`, a ban, and a real Stars refund.
2. **Launch checks:**
   1. Phone test with a second Telegram account:
      - create a mahalla, the friend plays, the owner gets the push, the dashboard updates;
      - the sheet drag does not close the app, and the BackButton works;
      - skin preview, then buy with real Stars;
      - Telegram story, and saving the Instagram image.
      - the isometric map: pan and pinch never drag the sheet or close the app; tap bubbles; panning a 300-neighbour mahalla is smooth; the story card renders in Telegram iOS.
   2. **The user proofreads** the Uzbek: the 62 questions, tier and milestone names, bot texts and UI texts. This includes the dashboard v2 strings "Ko'rinish", "Ulashish", "Qo'yish", "Bepul", "Sizda", "ga olish" and "Mahallangizni ochgan hamma shunday ko'radi.", and the map strings "Mening hovlim", "Suring va kattalashtiring", "{n} qo'shni qoldi", "Qo'shni", "Yaqinlashtirish" and "Uzoqlashtirish".
      - It also includes the warm chat texts: `shared/chat.ts` (share invites, push) and `server/bot.ts` (`/start` for the owner and the friend, the payment success message, and the buttons "🏡 Mahallamni qurish", "🚪 Mahallaga kirish", "👀 Ko'rish" and "🏡 Mahallamni ko'rish").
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
10. ~~**Zoom and pan** for very large mahallas.~~ Done with the isometric map.
11. **A named mascot** for the Instagram series. Candidate: a warm "mahalla oqsoqoli". It must have no fortune-telling.
12. **Map follow-ups**, deferred from the final review. Check each one against the phone test first.
    1. **Story card size:** cull the card to `cardView`. `shareCard.ts` renders every item: an 870KB SVG at 300 neighbours and 2.4MB at 1000. That risks the Telegram iOS `<img>` decode for big mahallas. Do this one first.
    2. **Play page scroll:** a swipe or wheel over the friend's map (`.town-block` 58vh, `touch-action: none`) never scrolls the page. Options: a shorter map on Play, or wheel scrolls unless Ctrl is held.
    3. **Stale friend slot:** in a race, it clamps onto another neighbour's plot in `buildTown.ts`.
       - Fix: `crowd[me.tier] = max(crowd, slot + 1)`.
       - In `GET /mahalla/:code`, take `tier` from the stored attempt row.
    4. **Screen readers:** `role="img"` on the map box hides the "Mening hovlim" and +/− buttons from them. Move the role to `.town-layer`.
    5. **Arrival glide timer:** a drag in its first 450ms does not cancel it.
    6. **Commit during a gesture:** it can drop a few px of motion, because the layout effect resets `cur`.
    7. **Duplicate gradient id:** `id="glow"` is used twice (still and motion svg). Suffix it with `uid`.
    8. **Server slot test:** add one for `slotOf` and the attempt response's `slot`.
    9. **Nits:**
       - `.town-me` has no style.
       - The first 8px of a drag are swallowed.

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
