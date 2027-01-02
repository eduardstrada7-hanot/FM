import { randomBytes } from "node:crypto";
import { LIMITS, RATES } from "./rates.js";
import { claimOnce, rateLimit, readJson, writeJson } from "./redis.js";

function newId(prefix) {
  return `${prefix}${randomBytes(12).toString("hex")}`;
}

function coin() {
  return randomBytes(1)[0] < 128 ? "heads" : "tails";
}

export async function startFlip(session) {
  const flipId = newId("f");
  await writeJson(`fm:flip:${flipId}`, {
    flipId,
    sessionId: session.id,
    streak: 0,
    open: true,
    lastAt: 0,
    startedAt: Date.now(),
  }, 60 * 30);
  return { flipId, streak: 0 };
}

export async function playFlip(session, body) {
  const flip = await readJson(`fm:flip:${body.flipId}`);
  if (!flip || !flip.open || flip.sessionId !== session.id) {
    const error = new Error("That coin flip table is closed.");
    error.status = 400;
    throw error;
  }
  if (Date.now() - flip.lastAt < LIMITS.flipMinMs) {
    const error = new Error("The coin is still in the air.");
    error.status = 400;
    throw error;
  }
  const call = body.call === "tails" ? "tails" : body.call === "heads" ? "heads" : "";
  if (!call) {
    const error = new Error("Call heads or tails.");
    error.status = 400;
    throw error;
  }
  const face = coin();
  const win = face === call;
  flip.lastAt = Date.now();
  let aer = 0;
  if (win) {
    flip.streak += 1;
    aer = RATES.flipBase + Math.max(0, flip.streak - 1) * RATES.flipStreak;
  } else {
    flip.open = false;
  }
  await writeJson(`fm:flip:${flip.flipId}`, flip, 60 * 30);
  return { face, win, streak: flip.streak, aer, open: flip.open };
}

export async function startStack(session) {
  const stackId = newId("k");
  const seed = randomBytes(4).readUInt32BE(0);
  await writeJson(`fm:stack:${stackId}`, {
    stackId,
    sessionId: session.id,
    seed,
    startedAt: Date.now(),
    used: false,
  }, 60 * 30);
  return { stackId, seed, block: 168, maxBlocks: RATES.stackMaxBlocks };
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

export function replayStack(seed, drops) {
  const rand = mulberry32(seed);
  let width = 168;
  let left = 40;
  let stacked = 0;
  const log = [];
  for (const drop of drops) {
    const dir = stacked % 2 === 0 ? 1 : -1;
    const speed = 90 + stacked * 8;
    const travel = Math.max(0, Number(drop) || 0);
    const span = 220;
    let x = dir > 0 ? 16 : 16 + span;
    x += dir * speed * (travel / 1000);
    const cycle = span * 2;
    let pos = ((x - 16) % cycle + cycle) % cycle;
    if (pos > span) pos = cycle - pos;
    const blockLeft = 16 + pos;
    const overlapLeft = Math.max(left, blockLeft);
    const overlapRight = Math.min(left + width, blockLeft + width);
    const overlap = overlapRight - overlapLeft;
    log.push({ blockLeft, overlap });
    if (overlap < 18) break;
    left = overlapLeft;
    width = overlap;
    stacked += 1;
    if (stacked >= RATES.stackMaxBlocks) break;
    rand();
  }
  return { stacked, aer: stacked * RATES.stackBlock };
}

export async function finishStack(session, body) {
  const stack = await readJson(`fm:stack:${body.stackId}`);
  if (!stack || stack.used || stack.sessionId !== session.id) {
    const error = new Error("That stack ticket is closed.");
    error.status = 400;
    throw error;
  }
  const drops = Array.isArray(body.drops) ? body.drops.slice(0, RATES.stackMaxBlocks + 2) : [];
  if (drops.length < 1) {
    const error = new Error("Drop at least one bill.");
    error.status = 400;
    throw error;
  }
  const wall = Date.now() - stack.startedAt;
  if (wall < drops.length * LIMITS.stackMinMs) {
    const error = new Error("Those drops landed faster than a real stack.");
    error.status = 400;
    throw error;
  }
  for (const drop of drops) {
    const ms = Number(drop);
    if (!Number.isFinite(ms) || ms < 80 || ms > 8000) {
      const error = new Error("A drop timing was not a real tap.");
      error.status = 400;
      throw error;
    }
  }
  if (!(await claimOnce(`fm:stackused:${stack.stackId}`, 60 * 30))) {
    const error = new Error("That stack ticket is closed.");
    error.status = 409;
    throw error;
  }
  stack.used = true;
  await writeJson(`fm:stack:${stack.stackId}`, stack, 60 * 30);
  const result = replayStack(stack.seed, drops);
  return result;
}

export async function guardGame(ip, sessionId, name, limit) {
  if (!(await rateLimit(`fm:rl:${name}:${ip}`, limit, 3600))) {
    const error = new Error("That game needs a short break.");
    error.status = 429;
    throw error;
  }
  if (!(await rateLimit(`fm:rl:${name}:sess:${sessionId}`, limit, 3600))) {
    const error = new Error("This ledger already played that game enough for now.");
    error.status = 429;
    throw error;
  }
}
