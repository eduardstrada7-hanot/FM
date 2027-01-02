import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { clientIp, scoreLooksReal } from "./guard.js";
import { challengeFor, dateAllowed, yesterday } from "./daily.js";
import { gradeQuiz, publicQuiz } from "./quiz.js";
import { LIMITS, RATES, roundAer } from "./rates.js";
import { claimOnce, rateLimit, readJson, redis, redisConfigured, withLock, writeJson } from "./redis.js";

const SESSION_TTL = 60 * 60 * 24 * 120;

function env(name) {
  return (process.env[name] || "").trim();
}

function signingSecret() {
  return env("AER_SIGNING_SECRET") || env("ADMIN_TOKEN") || env("KV_REST_API_TOKEN") || env("UPSTASH_REDIS_REST_TOKEN") || (process.env.AER_DEV_MEMORY === "true" ? "dev-aer-secret" : "");
}

export function aerReady() {
  return redisConfigured() && Boolean(signingSecret());
}

function dayKey(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

function newId(prefix) {
  return `${prefix}${randomBytes(12).toString("hex")}`;
}

function sign(text) {
  return createHmac("sha256", signingSecret()).update(text).digest("hex");
}

function safeEqual(a, b) {
  const left = Buffer.from(String(a || ""));
  const right = Buffer.from(String(b || ""));
  return left.length === right.length && timingSafeEqual(left, right);
}

function sessionKey(id) {
  return `fm:aer:sess:${id}`;
}

function historyKey(id) {
  return `fm:aer:hist:${id}`;
}

async function loadSession(id) {
  if (!/^[a-z0-9]{16,64}$/i.test(String(id || ""))) return null;
  return readJson(sessionKey(id));
}

async function saveSession(session) {
  await writeJson(sessionKey(session.id), session, SESSION_TTL);
}

async function pushHistory(sessionId, entry) {
  await redis(["LPUSH", historyKey(sessionId), JSON.stringify(entry)]);
  await redis(["LTRIM", historyKey(sessionId), "0", "39"]);
  await redis(["EXPIRE", historyKey(sessionId), String(SESSION_TTL)]);
}

export async function readHistory(sessionId) {
  const rows = (await redis(["LRANGE", historyKey(sessionId), "0", "39"])) || [];
  return rows.map((row) => {
    try { return JSON.parse(row); } catch { return null; }
  }).filter(Boolean);
}

function blankSession(id, ip) {
  return {
    id,
    ip,
    createdAt: Date.now(),
    balance: 0,
    earnedToday: 0,
    day: dayKey(),
    roundsToday: 0,
    printsToday: 0,
    postsToday: 0,
    caught: 0,
    printed: 0,
    posted: 0,
    quizDay: "",
    spinDay: "",
    spinPrize: null,
    daily: { date: "", gold: 0, caught: 0, power: 0, score: 0, combo: 0, done: false, streak: 0, lastDone: "" },
    badges: [],
    lastRedeemAt: 0,
    redeemAddress: "",
  };
}

function rollDay(session) {
  const today = dayKey();
  if (session.day !== today) {
    session.day = today;
    session.earnedToday = 0;
    session.roundsToday = 0;
    session.printsToday = 0;
    session.postsToday = 0;
  }
  return session;
}

async function credit(session, amount, reason, ip) {
  return withLock(`fm:aer:lock:${session.id}`, async () => {
    const fresh = rollDay((await loadSession(session.id)) || session);
    const want = Math.max(0, Math.floor(amount));
    if (!want) return 0;
    const room = Math.max(0, RATES.dailyCap - (fresh.earnedToday || 0));
    const ipKey = `fm:aer:ip:${ip}:${fresh.day}`;
    const ipEarned = Number(await redis(["GET", ipKey]) || 0);
    const ipRoom = Math.max(0, RATES.ipDailyCap - ipEarned);
    const granted = Math.min(want, room, ipRoom);
    if (!granted) return 0;
    fresh.balance += granted;
    fresh.earnedToday += granted;
    session.balance = fresh.balance;
    session.earnedToday = fresh.earnedToday;
    session.day = fresh.day;
    await redis(["INCRBY", ipKey, String(granted)]);
    await redis(["EXPIRE", ipKey, String(60 * 60 * 48)]);
    await saveSession(fresh);
    await pushHistory(fresh.id, { at: Date.now(), delta: granted, reason, balance: fresh.balance });
    return granted;
  });
}

async function awardBadge(session, id, ip) {
  if (session.badges.includes(id)) return 0;
  session.badges.push(id);
  await saveSession(session);
  return credit(session, RATES.achievement, `Achievement: ${id}`, ip);
}

async function checkBadges(session, ip) {
  let gained = 0;
  if (session.caught >= 100) gained += await awardBadge(session, "catch100", ip);
  if (session.printed >= 10) gained += await awardBadge(session, "print10", ip);
  if ((session.daily?.streak || 0) >= 7) gained += await awardBadge(session, "streak7", ip);
  if (session.posted >= 1) gained += await awardBadge(session, "post", ip);
  if (session.quizDay) gained += await awardBadge(session, "quiz", ip);
  if (session.spinDay) gained += await awardBadge(session, "spin", ip);
  return gained;
}

function noteDaily(session, partial, localDate) {
  if (!dateAllowed(localDate)) return false;
  const daily = session.daily || blankSession(session.id, session.ip).daily;
  if (daily.date !== localDate) {
    daily.date = localDate;
    daily.gold = 0;
    daily.caught = 0;
    daily.power = 0;
    daily.score = 0;
    daily.combo = 0;
    daily.done = daily.lastDone === localDate;
  }
  daily.gold += partial.gold || 0;
  daily.caught += partial.caught || 0;
  daily.power += partial.power || 0;
  daily.score = Math.max(daily.score || 0, partial.score || 0);
  daily.combo = Math.max(daily.combo || 0, partial.combo || 0);
  session.daily = daily;
  const challenge = challengeFor(localDate);
  const value = daily[challenge.stat] || 0;
  if (!daily.done && value >= challenge.target) {
    daily.done = true;
    daily.streak = daily.lastDone === yesterday(localDate) ? (daily.streak || 0) + 1 : 1;
    daily.lastDone = localDate;
    return true;
  }
  return false;
}

export async function createSession(req) {
  if (!aerReady()) return { configured: false };
  const ip = clientIp(req);
  if (!(await rateLimit(`fm:rl:aer:sess:${ip}`, 16, 3600))) {
    const error = new Error("Too many new Aer ledgers from this network. Try later.");
    error.status = 429;
    throw error;
  }
  const id = newId("s");
  const session = blankSession(id, ip);
  await saveSession(session);
  return { configured: true, sessionId: id, balance: 0, createdAt: session.createdAt };
}

export async function sessionState(sessionId) {
  if (!aerReady()) return { configured: false, balance: 0, history: [] };
  const session = await loadSession(sessionId);
  if (!session) return { configured: true, missing: true, balance: 0, history: [] };
  rollDay(session);
  return {
    configured: true,
    sessionId: session.id,
    balance: session.balance,
    createdAt: session.createdAt,
    earnedToday: session.earnedToday,
    dailyCap: RATES.dailyCap,
    history: await readHistory(session.id),
    badges: session.badges,
    redeemable: Math.floor(session.balance / 1_000_000),
  };
}

async function requireSession(sessionId) {
  const session = await loadSession(sessionId);
  if (!session) {
    const error = new Error("Start a fresh Aer ledger first.");
    error.status = 401;
    throw error;
  }
  return rollDay(session);
}

export async function startRound(req, body) {
  const ip = clientIp(req);
  if (!(await rateLimit(`fm:rl:aer:round:${ip}`, 30, 3600))) {
    const error = new Error("The press needs a short break.");
    error.status = 429;
    throw error;
  }
  const session = await requireSession(body.sessionId);
  if (!(await rateLimit(`fm:rl:aer:round:sess:${session.id}`, 24, 3600))) {
    const error = new Error("This Aer ledger already started enough catch rounds.");
    error.status = 429;
    throw error;
  }
  if (session.roundsToday >= RATES.roundsPerDay) {
    const error = new Error("Today’s credited catch rounds are done. The game still plays for fun.");
    error.status = 429;
    throw error;
  }
  const roundId = newId("r");
  const startedAt = Date.now();
  const token = `${roundId}.${session.id}.${startedAt}.${sign(`${roundId}.${session.id}.${startedAt}`)}`;
  await writeJson(`fm:aer:round:${roundId}`, { roundId, sessionId: session.id, startedAt, used: false }, 60 * 30);
  return { token, startedAt };
}

export async function finishRound(req, body) {
  const ip = clientIp(req);
  const session = await requireSession(body.sessionId);
  const token = String(body.token || "");
  const [roundId, sessionId, startedAt, mac] = token.split(".");
  if (!roundId || sessionId !== session.id || !safeEqual(mac, sign(`${roundId}.${sessionId}.${startedAt}`))) {
    const error = new Error("That catch round ticket is not valid.");
    error.status = 400;
    throw error;
  }
  const round = await readJson(`fm:aer:round:${roundId}`);
  if (!round || round.used || round.sessionId !== session.id) {
    const error = new Error("That catch round was already counted.");
    error.status = 409;
    throw error;
  }
  const wall = Date.now() - Number(startedAt);
  const durationMs = Number(body.durationMs);
  if (wall < LIMITS.roundMinWallMs || wall > LIMITS.roundMaxWallMs || durationMs > wall + 4000) {
    const error = new Error("That round timing does not match a real press shift.");
    error.status = 400;
    throw error;
  }
  if (!scoreLooksReal(body)) {
    const error = new Error("That score does not match a real 45-second round.");
    error.status = 400;
    throw error;
  }
  const caught = Math.floor(Number(body.caught) || 0);
  const gold = Math.floor(Number(body.gold) || 0);
  const power = Math.floor(Number(body.power) || 0);
  const seconds = Math.max(1, durationMs / 1000);
  if (caught / seconds > 5.5 || gold > 48 || power > 28 || gold > caught) {
    const error = new Error("That catch rate is faster than the press can print.");
    error.status = 400;
    throw error;
  }
  if (!(await claimOnce(`fm:aer:roundused:${roundId}`, 60 * 30))) {
    const error = new Error("That catch round was already counted.");
    error.status = 409;
    throw error;
  }
  round.used = true;
  await writeJson(`fm:aer:round:${roundId}`, round, 60 * 30);
  session.roundsToday += 1;
  session.caught += caught;
  const dailyDone = noteDaily(session, {
    gold: Math.floor(Number(body.gold) || 0),
    caught,
    power: Math.floor(Number(body.power) || 0),
    score: Math.floor(Number(body.score) || 0),
    combo: Math.floor(Number(body.combo) || 0),
  }, body.localDate);
  await saveSession(session);
  const gained = await credit(session, roundAer(body), "Catch round", ip);
  let dailyGain = 0;
  if (dailyDone) dailyGain = await credit(session, RATES.dailyChallenge, "Daily challenge", ip);
  const badgeGain = await checkBadges(session, ip);
  return {
    gained: gained + dailyGain + badgeGain,
    balance: session.balance,
    dailyDone,
  };
}

export async function startQuiz(req, body) {
  const ip = clientIp(req);
  if (!(await rateLimit(`fm:rl:aer:quiz:${ip}`, 12, 3600))) {
    const error = new Error("The quiz printer needs a short break.");
    error.status = 429;
    throw error;
  }
  const session = await requireSession(body.sessionId);
  if (!(await rateLimit(`fm:rl:aer:quiz:sess:${session.id}`, 6, 3600))) {
    const error = new Error("This Aer ledger already opened enough quiz sheets.");
    error.status = 429;
    throw error;
  }
  const quizId = newId("q");
  await writeJson(`fm:aer:quiz:${quizId}`, { quizId, sessionId: session.id, startedAt: Date.now(), used: false }, 60 * 30);
  return { quizId, questions: publicQuiz() };
}

export async function finishQuiz(req, body) {
  const ip = clientIp(req);
  const session = await requireSession(body.sessionId);
  const quiz = await readJson(`fm:aer:quiz:${body.quizId}`);
  if (!quiz || quiz.used || quiz.sessionId !== session.id) {
    const error = new Error("That quiz sheet is closed.");
    error.status = 400;
    throw error;
  }
  if (Date.now() - quiz.startedAt < LIMITS.quizMinMs) {
    const error = new Error("Read the jokes. The printer noticed the speed-run.");
    error.status = 400;
    throw error;
  }
  const score = gradeQuiz(body.answers);
  if (score == null) {
    const error = new Error("Send every quiz answer.");
    error.status = 400;
    throw error;
  }
  if (!(await claimOnce(`fm:aer:quizused:${quiz.quizId}`, 60 * 30))) {
    const error = new Error("That quiz sheet is closed.");
    error.status = 400;
    throw error;
  }
  quiz.used = true;
  await writeJson(`fm:aer:quiz:${body.quizId}`, quiz, 60 * 30);
  let gained = 0;
  if (session.quizDay !== session.day) {
    session.quizDay = session.day;
    await saveSession(session);
    gained += await credit(session, RATES.quiz, "MUNY quiz", ip);
    gained += await awardBadge(session, "quiz", ip);
  }
  return { score, gained, balance: session.balance };
}

export async function claimSpin(req, body) {
  const ip = clientIp(req);
  const session = await requireSession(body.sessionId);
  if (!(await rateLimit(`fm:rl:aer:spin:sess:${session.id}`, 4, 3600))) {
    const error = new Error("The spin wheel needs a pause.");
    error.status = 429;
    throw error;
  }
  const prizes = [
    { id: "ink:midnight", label: "Midnight press ink" },
    { id: "ink:candy", label: "Candy foil ink" },
    { id: "stamp:brrr", label: "BRRR stamp" },
    { id: "stamp:streak", label: "On a streak stamp" },
    { id: "stamp:fresh", label: "Fresh ink stamp" },
    { id: "graffiti:chrome", label: "Chrome tag" },
    { id: "graffiti:goldtag", label: "Gold marker" },
    { id: "cheer", label: "A loud printer cheer" },
  ];
  if (session.spinDay === session.day && session.spinPrize) {
    return { prize: session.spinPrize, gained: 0, balance: session.balance, already: true };
  }
  const prize = prizes[Math.floor(Math.random() * prizes.length)];
  session.spinDay = session.day;
  session.spinPrize = prize;
  await saveSession(session);
  let gained = await credit(session, RATES.spin, "Printer spin", ip);
  gained += await awardBadge(session, "spin", ip);
  return { prize, gained, balance: session.balance, already: false };
}

export async function claimPrint(req, body) {
  const ip = clientIp(req);
  if (!(await rateLimit(`fm:rl:aer:print:${ip}`, 16, 3600))) {
    const error = new Error("The print counter needs a pause.");
    error.status = 429;
    throw error;
  }
  const session = await requireSession(body.sessionId);
  if (session.printsToday >= RATES.printsPerDay) {
    return { gained: 0, balance: session.balance, capped: true };
  }
  session.printsToday += 1;
  session.printed += 1;
  await saveSession(session);
  let gained = await credit(session, RATES.print, "Printed a bill", ip);
  gained += await checkBadges(session, ip);
  return { gained, balance: session.balance };
}

export async function creditGalleryPost(sessionId, ip) {
  if (!aerReady() || !sessionId) return 0;
  const session = await loadSession(sessionId);
  if (!session) return 0;
  rollDay(session);
  if (session.postsToday >= RATES.galleriesPerDay) return 0;
  session.postsToday += 1;
  session.posted += 1;
  await saveSession(session);
  let gained = await credit(session, RATES.gallery, "Bill wall post", ip);
  gained += await checkBadges(session, ip);
  return gained;
}

export async function debitRedeem(session, amount, reason) {
  return withLock(`fm:aer:lock:${session.id}`, async () => {
    const fresh = await loadSession(session.id);
    if (!fresh || fresh.balance < amount) {
      const error = new Error("Not enough Aer for a full redeem.");
      error.status = 400;
      throw error;
    }
    fresh.balance -= amount;
    session.balance = fresh.balance;
    await saveSession(fresh);
    await pushHistory(fresh.id, { at: Date.now(), delta: -amount, reason, balance: fresh.balance });
    return fresh.balance;
  });
}

export async function refundRedeem(sessionId, amount, reason) {
  const session = await loadSession(sessionId);
  if (!session) return;
  await withLock(`fm:aer:lock:${session.id}`, async () => {
    const fresh = await loadSession(sessionId);
    if (!fresh) return;
    fresh.balance += amount;
    await saveSession(fresh);
    await pushHistory(fresh.id, { at: Date.now(), delta: amount, reason, balance: fresh.balance });
  });
}

export { loadSession, saveSession, requireSession };
