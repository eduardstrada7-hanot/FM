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

The public roadmap says FunyMuny is the engagement coin: play, earn Aer, redeem `$FM`. It lists the Aer faucet, Q1 2027 coffee-shop rewards in `$FM`, and March 2027 `$FM` staking. Staking is marked in testing / testnet beta. It is being tested and is not live yet. The staking panel is a demo explainer only. It does not lock real tokens, and it shows no APY, no payout, and no price. Future items are a Minswap pool and Midnight network plans. Those are plans, not live launches.

## Play

The Play section holds the daily MUNY drop, weekly catch-game scores, the bill wall, a once-a-day cosmetic spin, a joke quiz, and a trophy case. Daily streaks, spins, quiz progress, and trophies stay in the browser. Scores stay for bragging rights. Aer, when the server ledger is on, are separate fun points.

The public weekly board and bill wall need a Redis store. Until those keys exist, both fall back to this browser only.

Add either pair in the Vercel project settings, then redeploy:

- `KV_REST_API_URL` and `KV_REST_API_TOKEN` from Vercel KV
- or `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` from Upstash Redis

Do not commit the values. The serverless routes are `/api/status`, `/api/scores`, `/api/gallery`, `/api/aer`, `/api/faucet`, and `/api/admin`.

## Aer and the FM faucet

Aer are fun points with no cash value. The browser never decides the balance. The server credits Aer in Redis after signed round tickets, quiz grading, and daily caps. A full `1,000,000` Aer can redeem for `10` FM. FM uses 6 decimals, so that send is `10000000` base units.

Typical honest earn rates:

- Catch round: 18 Aer per bill, plus 36 per golden bill, plus 22 per power-up, capped at 1,200 Aer and 8 credited rounds a day
- Daily challenge: 2,500 Aer once a day, counted from verified catch rounds
- Quiz: 700 Aer once a day, graded on the server, and only after 20 seconds
- Spin: 200 Aer once a day
- Achievement: 1,800 Aer once per badge
- Print: 40 Aer, up to 5 credited prints a day
- Gallery post: 160 Aer, up to 2 credited posts a day
- Daily account cap: 22,000 Aer. Daily IP cap: 36,000 Aer

A typical day of real play lands well under the daily cap, so 1,000,000 Aer takes repeated visits, not one sitting.

Anti-cheat and payout guards:

- Signed catch-round tickets issued at game start
- Server checks on score, duration, wall-clock time, and catch rate
- Per-session, per-IP, and per-address rate limits
- Daily earn caps, a 24-hour account age, and a 24-hour redeem cooldown
- Per-address and global daily FM budgets
- Idempotent payout records and one-time round or quiz tickets
- `FAUCET_ENABLED` kill switch and optional `FAUCET_MANUAL_APPROVAL` queue behind `ADMIN_TOKEN`

Add these in Vercel before any real send. Defaults stay on preprod. Mainnet sends stay locked unless `CARDANO_NETWORK=mainnet` and `FAUCET_ALLOW_MAINNET=true`.

- `KV_REST_API_URL` and `KV_REST_API_TOKEN`, or the Upstash pair above
- `AER_SIGNING_SECRET`
- `FAUCET_ENABLED=true` only when ready to send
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

Until the wallet keys, enable flag, and daily budget are set, redeems queue as pending and the page says the faucet opens soon. The default policy and asset name are the mainnet FM token. A preprod dry run needs a preprod test asset in those two env vars, plus a funded preprod hot wallet.

## Press game

The press section is a 45-second catch game. Falling bills use the full `$FM` logo, flutter as they drop, and ramp up with rugs and power-ups. Scores stay in the browser for fun. Credited rounds can earn Aer fun points. Aer have no cash value.

## Stickers

The meme gallery cards flip to short original money stories. Download and share stay on the front of each card.

## Bills

People download a personalized bill. The default name on the bill is We the People. The printer has ink, paper, border, face, stamp, graffiti, and effect controls, plus a randomize button and a short bill ID. Photos are processed in the browser and are never uploaded. The downloaded PNG includes the finished note.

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
