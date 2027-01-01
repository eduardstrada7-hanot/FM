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
3. Deploy from `main`. The site works with no environment variables. The weekly leaderboard and public bill wall stay local until the optional Redis keys below are set.

## Config

Edit `src/config.js`:

- `ASSET_ID` — full Cardano asset id. If cleared, the copy button copies the Solada coin link.
- `CONTACT_URL` — get-involved link for shops, volunteers, and artists.
- `community.x`, `community.discord`, `community.telegram` — social placeholders.

## Roadmap

The roadmap lists two planned items: Q1 2027 coffee-shop rewards in `$FM`, and March 2027 `$FM` staking. Staking is marked in testing / testnet beta. It is being tested and is not live yet. The staking panel is a demo explainer only. It does not lock real tokens, and it shows no APY, no payout, and no price.

## Play

The Play section holds the daily MUNY drop, weekly catch-game scores, the bill wall, a once-a-day cosmetic spin, a joke quiz, and a trophy case. Daily streaks, spins, quiz progress, and trophies stay in the browser. Scores and gallery posts are for fun. There are no token prizes.

The public weekly board and bill wall need a Redis store. Until those keys exist, both fall back to this browser only.

Add either pair in the Vercel project settings, then redeploy:

- `KV_REST_API_URL` and `KV_REST_API_TOKEN` from Vercel KV
- or `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` from Upstash Redis

Do not commit the values. The serverless routes are `/api/status`, `/api/scores`, and `/api/gallery`.

## Press game

The press section is a 45-second catch game. Falling bills use the full `$FM` logo, flutter as they drop, and ramp up with rugs and power-ups. Scores stay in the browser for fun. There is no wallet and no token reward.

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
