/** Published spin table. Weights are out of 10,000. Jackpot is 1 in 10,000. */
export const SPIN_WEIGHT_TOTAL = 10_000;

export const SPIN_PRIZES = [
  { id: "aer-100", label: "100 Aer", aer: 100, weight: 4200 },
  { id: "aer-250", label: "250 Aer", aer: 250, weight: 2500 },
  { id: "aer-500", label: "500 Aer", aer: 500, weight: 1600 },
  { id: "aer-1000", label: "1,000 Aer", aer: 1000, weight: 900 },
  { id: "aer-2500", label: "2,500 Aer", aer: 2500, weight: 500 },
  { id: "aer-5000", label: "5,000 Aer", aer: 5000, weight: 220 },
  { id: "aer-10000", label: "10,000 Aer", aer: 10000, weight: 60 },
  { id: "aer-25000", label: "25,000 Aer", aer: 25000, weight: 15 },
  { id: "aer-100000", label: "100,000 Aer", aer: 100000, weight: 4 },
  { id: "aer-1000000", label: "1,000,000 Aer", aer: 1_000_000, weight: 1 },
];

export function spinExpectedValue() {
  const total = SPIN_PRIZES.reduce((sum, prize) => sum + prize.aer * prize.weight, 0);
  return total / SPIN_WEIGHT_TOTAL;
}

export function publicSpinOdds() {
  return {
    freeSpinsPerDay: 1,
    extraSpinsPerDay: 2,
    extraSpinRule: "One extra spin after a credited press round, up to 2 extras a day.",
    bankedOutsideDailyCap: true,
    expectedAer: spinExpectedValue(),
    prizes: SPIN_PRIZES.map((prize, index) => ({
      index,
      id: prize.id,
      label: prize.label,
      aer: prize.aer,
      weight: prize.weight,
      odds: prize.weight / SPIN_WEIGHT_TOTAL,
      oneIn: Math.round(SPIN_WEIGHT_TOTAL / prize.weight),
    })),
  };
}

export function pickSpinPrize(randomInt) {
  let ticket = randomInt(SPIN_WEIGHT_TOTAL);
  for (let index = 0; index < SPIN_PRIZES.length; index += 1) {
    ticket -= SPIN_PRIZES[index].weight;
    if (ticket < 0) return { ...SPIN_PRIZES[index], index };
  }
  return { ...SPIN_PRIZES[0], index: 0 };
}
