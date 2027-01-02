const CHALLENGES = [
  { id: "gold", stat: "gold", target: 6, label: "Catch 6 golden bills" },
  { id: "catch", stat: "caught", target: 25, label: "Catch 25 bills" },
  { id: "score", stat: "score", target: 400, label: "Score 400 fun points" },
  { id: "combo", stat: "combo", target: 4, label: "Reach combo x4" },
  { id: "power", stat: "power", target: 3, label: "Grab 3 power-ups" },
  { id: "gold8", stat: "gold", target: 8, label: "Catch 8 golden bills" },
];

function hashSeed(text) {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function mulberry32(seed) {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

export function utcDate(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

export function dateAllowed(localDate) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(localDate || ""))) return false;
  const utc = Date.parse(`${utcDate()}T00:00:00Z`);
  const got = Date.parse(`${localDate}T00:00:00Z`);
  return Number.isFinite(got) && Math.abs(got - utc) <= 36 * 60 * 60 * 1000;
}

export function challengeFor(date) {
  const rand = mulberry32(hashSeed(`funymuny-${date}`));
  // Client dailyDrop consumes ink, challenge, denom, paper, border, guilloche, seed, stamp.
  // Keep the same draw order so the server challenge matches the page.
  const inks = 14; // non-rare ink count used only to advance the seed
  rand(); // ink
  const challenge = CHALLENGES[Math.floor(rand() * CHALLENGES.length)];
  void inks;
  return challenge;
}

export function yesterday(date) {
  const stamp = Date.parse(`${date}T00:00:00Z`) - 86400000;
  return new Date(stamp).toISOString().slice(0, 10);
}
