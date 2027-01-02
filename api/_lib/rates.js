/** Aer earn table. 1,000,000 Aer redeems for 10 FM when the faucet is open. */
export const FM_PER_REDEEM = 10;
export const FM_DECIMALS = 6;

export function aerPerRedeem() {
  // Local dry runs may lower the bar. Production always uses 1,000,000.
  if (process.env.AER_DEV_MEMORY === "true" && process.env.VERCEL !== "1") {
    const override = Number(process.env.AER_DEV_REDEEM_COST || 0);
    if (override > 0) return Math.floor(override);
  }
  return 1_000_000;
}

export const RATES = {
  bill: 18,
  goldBonus: 36,
  power: 22,
  roundCap: 1200,
  roundsPerDay: 8,
  dailyChallenge: 2500,
  quiz: 700,
  spin: 200,
  achievement: 1800,
  print: 40,
  printsPerDay: 5,
  gallery: 160,
  galleriesPerDay: 2,
  dailyCap: 22000,
  ipDailyCap: 36000,
};

export const LIMITS = {
  minAccountAgeMs: 24 * 60 * 60 * 1000,
  redeemCooldownMs: 24 * 60 * 60 * 1000,
  quizMinMs: 20_000,
  roundMinWallMs: 40_000,
  roundMaxWallMs: 15 * 60 * 1000,
};

export function roundAer({ caught, gold, power }) {
  const bills = Math.max(0, Math.floor(Number(caught) || 0));
  const golden = Math.max(0, Math.min(bills, Math.floor(Number(gold) || 0)));
  const powers = Math.max(0, Math.floor(Number(power) || 0));
  const raw = bills * RATES.bill + golden * RATES.goldBonus + powers * RATES.power;
  return Math.min(RATES.roundCap, raw);
}
