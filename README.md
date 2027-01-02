# FunyMuny

Promo site for FunyMuny (`$FM`), the official community token of [Happyworld](https://happyworldzce.vercel.app): funny money with a serious mission for communities everywhere. The full glitch-stripe picture Eddie sent is the FunyMuny logo and the `$FM` token image. Buying `$FM` does not fund Happyworld causes or donations.

## Run

```bash
npm install
npm run dev
```

## Deploy on Vercel

1. Import `https://github.com/eduardstrada7-hanot/FM` in Vercel.
2. Use the Vite framework preset. The build command is `npm run build` and the output directory is `dist`.
3. Deploy from `main`. The site works with no environment variables. The weekly leaderboard and public bill wall stay local until the optional Redis keys below are set. Aer and faucet sends stay closed until the ledger and faucet keys are set.

## Config

Edit `src/config.js`:

- `ASSET_ID` — full Cardano asset id. If cleared, the copy button copies the Solada coin link.
- `CONTACT_URL` — get-involved link for shops, volunteers, and artists.
- `community.x`, `community.discord`, `community.telegram` — social placeholders.

## Roadmap

The public roadmap is an interactive timeline. Milestone copy lives in `src/roadmap-config.js`. Shipped items include the Solada launch, the website, the bill maker, the press game, story cards, the daily drop, the category quiz, the prize wheel, coin flip, stack, guest mode and sign-in, achievements, the gallery, the leaderboard, and Aer points. Minswap graduation is in progress and can show the live Solada raise. Upcoming items are the Aer faucet in February 2027, Q1 2027 coffee-shop rewards, staking marked in testing, and Midnight network plans. Staking is not live yet. The staking panel is a demo explainer only. It does not lock real tokens, and it shows no APY, no payout, and no price.

## Play

The Play section holds the daily MUNY drop, weekly catch-game scores, the bill wall, a free prize wheel, a category quiz, coin flip, stack, and a trophy case. Scores stay for bragging rights. Aer, when the server ledger is on, are fun points credited by the server.

The public weekly board and bill wall need a Redis store. Until those keys exist, both fall back to this browser only, and the wall says so.

Posted bills stay on the public wall for 45 days. Redis keeps each bill with a TTL taken from its post time, and a timestamp check hides anything older. Guests can browse the wall without signing in. The wall loads 12 bills at a time, newest first, with a top-votes sort and a this-week filter. Each live bill has a `/bill/<id>` link. After 45 days that link shows that the bill has expired. The wall and the bill maker both say bills stay up for 45 days, and each card shows the days left. Weekly contest winners keep their names, vote counts, and thumbnails after the bill itself leaves the wall.

Add either pair in the Vercel project settings, then redeploy:

- `KV_REST_API_URL` and `KV_REST_API_TOKEN` from Vercel KV
- or `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` from Upstash Redis

Do not commit the values. The serverless routes are `/api/status`, `/api/scores`, `/api/gallery`, `/api/aer`, `/api/auth`, `/api/faucet`, `/api/admin`, `/api/cron`, and `/api/solada`.

## Aer and the FM faucet

Aer are fun points with no cash value. The browser never decides the balance. The server credits Aer in Redis after signed round tickets, quiz grading, and daily caps. A full `1,000,000` Aer can redeem for `10` FM. FM uses 6 decimals, so that send is `10000000` base units.

Typical honest earn rates:

- Catch round: 40 Aer per bill, plus 80 per golden bill, plus 50 per power-up, capped at 3,600 Aer and 20 credited rounds a day. The on-screen score equals that Aer.
- Daily challenge: 8,000 Aer once a day, counted from verified catch rounds
- Quiz: 40 Aer per correct answer, plus 15 Aer for each correct answer once a streak reaches 3, up to 4,500 Aer and 8 rounds a day. Graded on the server after at least 20 seconds.
- Coin flip streak: 20 Aer plus 10 Aer per streak step, up to 1,500 Aer a day. The server flips the coin.
- Stack the MUNY: 40 Aer per kept bill, up to 2,000 Aer a day. The server replays the tap times.
- Achievement: 2,200 Aer once per badge
- Site click or tap: 10 Aer for a meaningful button, link, card, tab, or form control. Hero bill-rain clicks stay on their own 100 Aer rate and do not also pay the 10 Aer click. The server batches clicks, credits at most about 4 a second, ignores repeats of the same control, and rejects auto-clicker bursts. This counts toward the 100,000 daily cap.
- Hero token tap: 100 Aer per click that rains bills, up to 100 credited clicks and 10,000 Aer a day. This counts toward the 100,000 daily cap. The server credits at most about 3 clicks a second and ignores auto-clicker bursts.
- Print: 180 Aer, up to 8 credited prints a day
- Gallery post: 600 Aer, up to 3 credited posts a day
- Daily account cap: 100,000 Aer. Daily IP cap: 150,000 Aer
- Spin prizes and weekly bill-contest prizes bank outside the daily cap. See the spin table and the contest notes below.

Repeatable play inside the cap tops out under 100,000 Aer: 20 maxed catch rounds are 72,000, hero clicks add up to 10,000, site clicks add 10 Aer each until the daily cap, and the daily challenge, quiz, prints, gallery posts, coin flips, and stacks add the rest. The Convert Aer section shows the balance, the path to the next 1,000,000 Aer = 10 FM, a calculator, the earn rates, and redemption history. A dedicated honest player can approach 100,000 Aer in a long day and cannot pass the play cap, so 1,000,000 Aer from play alone takes at least 10 days.

## Spin odds

Free spins only: 1 a day, plus 1 extra spin after a credited press round, up to 2 extras a day. The server picks the prize. Expected value is 747 Aer per spin.

| Prize | Chance |
| --- | --- |
| 100 Aer | 42% |
| 250 Aer | 25% |
| 500 Aer | 16% |
| 1,000 Aer | 9% |
| 2,500 Aer | 5% |
| 5,000 Aer | 2.2% |
| 10,000 Aer | 0.6% |
| 25,000 Aer | 0.15% |
| 100,000 Aer | 0.04% |
| 1,000,000 Aer | 0.01% (1 in 10,000) |

Anti-cheat and payout guards:

- Signed catch-round tickets issued at game start
- Server checks on score, duration, wall-clock time, and catch rate
- Per-session, per-IP, and per-address rate limits
- Daily earn caps, a 24-hour account age, and a 24-hour redeem cooldown
- Per-address and global daily FM budgets
- Idempotent payout records and one-time round or quiz tickets
- `FAUCET_ENABLED` kill switch, `FAUCET_OPEN_DATE` default `2027-02-01`, and optional `FAUCET_MANUAL_APPROVAL` queue behind `ADMIN_TOKEN`

Add these in Vercel before any real send. Defaults stay on preprod. Mainnet sends stay locked unless `CARDANO_NETWORK=mainnet` and `FAUCET_ALLOW_MAINNET=true`.

- `KV_REST_API_URL` and `KV_REST_API_TOKEN`, or the Upstash pair above
- `AER_SIGNING_SECRET`
- `AUTH_SECRET` for guest and session cookies
- `AUTH_URL` set to the public site origin, such as `https://fm-khaki-five.vercel.app`
- `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` for Google sign-in. Add the redirect URI `https://YOUR-SITE/api/auth?step=google-callback`
- `RESEND_API_KEY` and `EMAIL_FROM` for email magic links
- `FAUCET_ENABLED=true` only when ready to send
- `FAUCET_OPEN_DATE` default `2027-02-01`. Redemption stays closed before that UTC date even if the faucet flag is on
- `FAUCET_WALLET_MNEMONIC` or `FAUCET_WALLET_SKEY`
- `FM_POLICY_ID` default `100d682bcbf0817ff8670f6ed36a3a3560c0ddd6b773bb4822090a21`
- `FM_ASSET_NAME` default `0014df10464d`
- `BLOCKFROST_PROJECT_ID` optional; otherwise the server uses Koios
- `CARDANO_NETWORK` default `preprod`
- `FAUCET_ALLOW_MAINNET=true` only for a deliberate mainnet open
- `FAUCET_DAILY_BUDGET_FM`
- `FAUCET_ADDRESS_DAILY_FM` optional, default `20`
- `FAUCET_MIN_ACCOUNT_AGE_HOURS` optional, default `24`
- `FAUCET_MANUAL_APPROVAL=true` to hold redeems for review
- `ADMIN_TOKEN` for `/api/admin`

Until `FAUCET_OPEN_DATE`, the redeem form stays closed and the page says the faucet opens February 2027. Aer can still be earned and banked. After that date, until the wallet keys, enable flag, and daily budget are set, redeems queue as pending and the page says the faucet opens soon. The default policy and asset name are the mainnet FM token. A preprod dry run needs a preprod test asset in those two env vars, plus a funded preprod hot wallet.

## Live Solada stats

`/api/solada` fetches the public Solada coin page, reads holders, market cap in NIGHT, raise progress toward the published graduation goal, and 24h trades, and caches that snapshot for 5 minutes. If the page cannot be read, the site says live stats unavailable and still links to Solada. These figures are a launchpad snapshot, not a price quote and not investment advice.

## Press game

Hit the press is a three-stage catch game: Night press, Money Storm, and a Rug Pull wave. Between stages the player picks an upgrade. Score equals Aer, using the catch rates above. The server still checks the signed round ticket, timing, and catch rate before it credits Aer. A mute toggle turns off the sound effects.

## Accounts

Guest mode starts on the first visit and stores a signed guest id in an HttpOnly cookie. Email magic link and Google sign-in merge guest Aer, badges, hidden bills, and best scores into the account. Guests can earn Aer. Redeeming needs a signed-in account. No passwords are stored.

## Gallery hides and reports

Hide for me stores the bill id on that guest or account and leaves the bill on the public wall. Unhide all clears that list. Report adds the bill to the admin review queue at `/api/admin` and does not remove it. An admin can dismiss the report or remove the bill. Admin removal is the only public takedown. Bills otherwise leave the wall when their 45 days are up.

## Weekly bill contest

The bill wall runs a free weekly contest. No purchase is required. Aer has no cash value. Signed-in accounts get one vote per bill, up or down. Guests cannot vote, accounts cannot vote for their own bill, and accounts younger than 24 hours cannot vote. A network or device that already sent several votes for the same bill is turned away. Reported bills under review cannot win.

Voting closes every Sunday at 8:00 PM America/New_York. `vercel.json` schedules `/api/cron` once a day at `5 1 * * *` (01:05 UTC), which is 8:05 PM America/New_York on Sunday in winter and 9:05 PM in summer. The Hobby plan only allows a daily cron. The handler closes a week only after that New York close, and a second run does not pay twice. Set `CRON_SECRET` in Vercel. Vercel sends `Authorization: Bearer CRON_SECRET` on cron calls. The same close also runs when the wall or `/api/status` is read, so a late cron still cannot double-pay. Posted bills expire from Redis after 45 days by key TTL and a timestamp check. That expiry does not use cron.

Places go to three different creators, ranked by net votes. A tie goes to the earlier post. If one creator holds more than one top bill, the next eligible bill takes the open place. Prizes are 1,000,000 Aer for first, 500,000 for second, and 200,000 for third, credited on the server outside the daily earn cap. Guest posts can sit on the wall and cannot win, because the prize needs an account.

`CONTEST_ENABLED=false` pauses prize credits. An admin can also pause or resume payouts, force a close, or override a week’s winners with `ADMIN_TOKEN` on `/api/admin` and `kind: "contest"`. Each close, prize, pause, and override is written to the contest audit log.

## Quiz bank

Quiz answers stay on the server. The browser only receives the question text, choices, category, and a category picture. The bank is split into one shard per category under `api/_lib/quiz-shards`.

Sources:

- Open Trivia Database, CC BY-SA 4.0, https://opentdb.com/. Questions are decoded, checked for one correct answer, and stripped of stale or ambiguous items. The site credits Open Trivia Database.
- Wikidata facts, CC0, https://www.wikidata.org/. Used for capitals, continents, currencies, cities, and chemical elements.
- Original FunyMuny questions.
- Category pictures are original FunyMuny SVG art, not scraped quiz images.

`python3 scripts/build-quiz-bank.py` rebuilds the shards from those sources. A player’s recent question ids are remembered so rounds avoid repeats.

Current bank: 10,288 questions. Money 247, crypto 79, animals 152, movies 640, history 591, science 942, geography 4,330, sports 222, music 563, food 79, space 112, pop culture 2,331. Of those, 5,177 came from Open Trivia Database after cleaning.

## Bills

People download a personalized bill. The printer is an eight-step maker with a live preview. Photos are oriented, framed, and filtered in the browser and are never uploaded. The downloaded PNG and the share image use that same preview.

## Stickers

The meme gallery cards flip to short original money stories. Download and share stay on the front of each card.

## Mint a bill as an NFT

The mint button and wallet connect stay hidden while `MINT_ENABLED` in `src/config.js` is `false`. The static site build does not load the mint screen. Mesh stays on the separate Node mint server, which Vercel does not run. The server mint routes stay closed unless the server environment also has `MINT_ENABLED=true`. The minting code is still in the repo for later.

When minting is turned back on, it stays off until the server has `PINATA_JWT` and `MINT_POLICY_SKEY`. The default network is Cardano preprod. Mainnet stays off unless `CARDANO_NETWORK=mainnet` and `CARDANO_ALLOW_MAINNET=true`.

- `PINATA_JWT` — Pinata JWT used only on the server to pin the bill PNG to IPFS.
- `MINT_POLICY_SKEY` — minting-policy secret. A 24-word mnemonic or a Cardano payment signing key. It never ships to the browser.
- `BLOCKFROST_PROJECT_ID` — optional. If empty, the server uses public Koios.
- `MINT_PRICE_LOVELACE` — optional mint price. Default `0`.
- `MINT_TREASURY_ADDRESS` — required only when the mint price is above 0.

`node scripts/make-policy-key.mjs` prints a new preprod policy mnemonic for Eddie to store in the secret. Do not commit that output.

The user pays the Cardano network fee. A typical mint also locks about 2 ADA with the NFT output.

Official buy page: https://www.solada.fun/coin/fm-2

`$FM` is a meme and community token, not an investment. Community programs on the site are planned, not completed work. Buying `$FM` does not fund Happyworld causes or donations.
