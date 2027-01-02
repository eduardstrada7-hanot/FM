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
  bill: 40,
  goldBonus: 80,
  power: 50,
  roundCap: 3600,
  roundsPerDay: 20,
  dailyChallenge: 8000,
  quizCorrect: 40,
  quizStreak: 15,
  quizDailyCap: 4500,
  quizRoundsPerDay: 8,
  achievement: 2200,
  print: 180,
  printsPerDay: 8,
  gallery: 600,
  galleriesPerDay: 3,
  flipBase: 20,
  flipStreak: 10,
  flipDailyCap: 1500,
  stackBlock: 40,
  stackDailyCap: 2000,
  stackMaxBlocks: 24,
  heroClick: 100,
  heroClicksPerDay: 100,
  heroClickDailyCap: 10000,
  siteClick: 10,
  extraSpinsPerDay: 2,
  dailyCap: 100000,
  ipDailyCap: 150000,
};

export const LIMITS = {
  minAccountAgeMs: 24 * 60 * 60 * 1000,
  redeemCooldownMs: 24 * 60 * 60 * 1000,
  quizMinMs: 20_000,
  quizMinPerQuestionMs: 1200,
  roundMinWallMs: 48_000,
  roundMaxWallMs: 15 * 60 * 1000,
  flipMinMs: 350,
  stackMinMs: 400,
};

export function roundAer({ caught, gold, power }) {
  const bills = Math.max(0, Math.floor(Number(caught) || 0));
  const golden = Math.max(0, Math.min(bills, Math.floor(Number(gold) || 0)));
  const powers = Math.max(0, Math.floor(Number(power) || 0));
  const raw = bills * RATES.bill + golden * RATES.goldBonus + powers * RATES.power;
  return Math.min(RATES.roundCap, raw);
}
