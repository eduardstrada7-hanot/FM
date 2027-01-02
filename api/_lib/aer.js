import { createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { ensurePlayer } from "./auth.js";
import { finishStack, guardGame, playFlip, startFlip, startStack } from "./games.js";
import { clientIp, scoreLooksReal } from "./guard.js";
import { challengeFor, dateAllowed, yesterday } from "./daily.js";
import { CATEGORIES, dealQuiz, gradeAnswer, publicQuestion, questionById } from "./quiz.js";
import { LIMITS, RATES, roundAer } from "./rates.js";
import { pickSpinPrize, publicSpinOdds } from "./spin-odds.js";
import { claimOnce, rateLimit, readJson, redis, redisConfigured, withLock, writeJson } from "./redis.js";

const SESSION_TTL = 60 * 60 * 24 * 120;

function env(name) {
  return (process.env[name] || "").trim();
}

function signingSecret() {
  return env("AER_SIGNING_SECRET") || env("AUTH_SECRET") || env("ADMIN_TOKEN") || env("KV_REST_API_TOKEN") || env("UPSTASH_REDIS_REST_TOKEN") || (process.env.AER_DEV_MEMORY === "true" ? "dev-aer-secret" : "");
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
  if (!/^[ags][a-z0-9]{15,63}$/i.test(String(id || ""))) return null;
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
    quizRoundsToday: 0,
    quizEarnedToday: 0,
    flipEarnedToday: 0,
    stackEarnedToday: 0,
    heroClicksToday: 0,
    heroClickEarnedToday: 0,
    siteClicksToday: 0,
    spinsUsed: 0,
    extraSpins: 0,
    caught: 0,
    printed: 0,
    posted: 0,
    quizDay: "",
    spinDay: "",
    spinPrize: null,
    quizSeen: [],
    daily: { date: "", gold: 0, caught: 0, power: 0, score: 0, combo: 0, done: false, streak: 0, lastDone: "" },
    badges: [],
    lastRedeemAt: 0,
    redeemAddress: "",
    mergedInto: "",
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
    session.quizRoundsToday = 0;
    session.quizEarnedToday = 0;
    session.flipEarnedToday = 0;
    session.stackEarnedToday = 0;
    session.heroClicksToday = 0;
    session.heroClickEarnedToday = 0;
    session.siteClicksToday = 0;
    session.spinsUsed = 0;
    session.extraSpins = 0;
  }
  session.quizSeen = Array.isArray(session.quizSeen) ? session.quizSeen : [];
  session.badges = Array.isArray(session.badges) ? session.badges : [];
  return session;
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function withLedgerLock(sessionId, fn) {
  let lastError = null;
  for (let attempt = 0; attempt < 8; attempt += 1) {
    try {
      return await withLock(`fm:aer:lock:${sessionId}`, fn);
    } catch (error) {
      if (error.status !== 409) throw error;
      lastError = error;
      await wait(30 + attempt * 20);
    }
  }
  throw lastError;
}

async function grantCredit(session, amount, reason, ip, outsideCap = false) {
  const fresh = rollDay((await loadSession(session.id)) || session);
  const want = Math.max(0, Math.floor(amount));
  if (!want) return 0;
  let granted = want;
  if (!outsideCap) {
    const room = Math.max(0, RATES.dailyCap - (fresh.earnedToday || 0));
    const ipKey = `fm:aer:ip:${ip}:${fresh.day}`;
    const ipEarned = Number(await redis(["GET", ipKey]) || 0);
    const ipRoom = Math.max(0, RATES.ipDailyCap - ipEarned);
    granted = Math.min(want, room, ipRoom);
    if (!granted) return 0;
    fresh.earnedToday += granted;
    await redis(["INCRBY", ipKey, String(granted)]);
    await redis(["EXPIRE", ipKey, String(60 * 60 * 48)]);
  }
  fresh.balance += granted;
  session.balance = fresh.balance;
  session.earnedToday = fresh.earnedToday;
  session.day = fresh.day;
  session.heroClicksToday = fresh.heroClicksToday || 0;
  session.heroClickEarnedToday = fresh.heroClickEarnedToday || 0;
  await saveSession(fresh);
  await pushHistory(fresh.id, { at: Date.now(), delta: granted, reason, balance: fresh.balance });
  return granted;
}

async function credit(session, amount, reason, ip, outsideCap = false) {
  return withLedgerLock(session.id, () => grantCredit(session, amount, reason, ip, outsideCap));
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

async function playerSession(req, res) {
  const player = await ensurePlayer(req, res);
  if (!player) {
    const error = new Error("The Aer ledger is offline.");
    error.status = 503;
    throw error;
  }
  let session = await loadSession(player.id);
  if (!session) {
    session = blankSession(player.id, clientIp(req));
    await saveSession(session);
  }
  if (session.mergedInto) {
    const error = new Error("This guest ledger was merged into an account. Sign in again.");
    error.status = 401;
    throw error;
  }
  return { player, session: rollDay(session) };
}

export async function mergeSession(guestId, accountId) {
  const guest = await loadSession(guestId);
  let account = await loadSession(accountId);
  if (!account) account = blankSession(accountId, guest?.ip || "");
  rollDay(account);
  if (guest && !guest.mergedInto) {
    rollDay(guest);
    account.balance += guest.balance || 0;
    if (guest.day === account.day) {
      account.earnedToday = Math.min(RATES.dailyCap, (account.earnedToday || 0) + (guest.earnedToday || 0));
      account.roundsToday = Math.min(RATES.roundsPerDay, (account.roundsToday || 0) + (guest.roundsToday || 0));
      account.quizEarnedToday = (account.quizEarnedToday || 0) + (guest.quizEarnedToday || 0);
      account.flipEarnedToday = (account.flipEarnedToday || 0) + (guest.flipEarnedToday || 0);
      account.stackEarnedToday = (account.stackEarnedToday || 0) + (guest.stackEarnedToday || 0);
      account.heroClicksToday = Math.min(RATES.heroClicksPerDay, (account.heroClicksToday || 0) + (guest.heroClicksToday || 0));
      account.heroClickEarnedToday = (account.heroClickEarnedToday || 0) + (guest.heroClickEarnedToday || 0);
      account.siteClicksToday = (account.siteClicksToday || 0) + (guest.siteClicksToday || 0);
    }
    account.caught = (account.caught || 0) + (guest.caught || 0);
    account.printed = (account.printed || 0) + (guest.printed || 0);
    account.posted = (account.posted || 0) + (guest.posted || 0);
    account.badges = [...new Set([...(account.badges || []), ...(guest.badges || [])])];
    account.quizSeen = [...new Set([...(account.quizSeen || []), ...(guest.quizSeen || [])])].slice(-400);
    account.createdAt = Math.min(account.createdAt || Date.now(), guest.createdAt || Date.now());
    guest.mergedInto = accountId;
    guest.balance = 0;
    await saveSession(guest);
    await pushHistory(account.id, { at: Date.now(), delta: 0, reason: "Guest progress merged", balance: account.balance });
  }
  await saveSession(account);
}

export async function sessionState(req, res) {
  if (!aerReady()) return { configured: false, balance: 0, history: [] };
  const { player, session } = await playerSession(req, res);
  const spinsLeft = Math.max(0, 1 + (session.extraSpins || 0) - (session.spinsUsed || 0));
  return {
    configured: true,
    sessionId: session.id,
    kind: player.kind,
    canRedeem: player.kind === "account",
    balance: session.balance,
    createdAt: session.createdAt,
    earnedToday: session.earnedToday,
    dailyCap: RATES.dailyCap,
    heroClicksToday: session.heroClicksToday || 0,
    heroClicksCap: RATES.heroClicksPerDay,
    heroClickAer: RATES.heroClick,
    siteClickAer: RATES.siteClick,
    siteClicksToday: session.siteClicksToday || 0,
    spinsLeft,
    spinsUsed: session.spinsUsed || 0,
    spinOdds: publicSpinOdds(),
    quizCategories: CATEGORIES,
    quizRoundsToday: session.quizRoundsToday || 0,
    quizRoundsCap: RATES.quizRoundsPerDay,
    quizStreak: session.quizStreak || 0,
    history: await readHistory(session.id),
    badges: session.badges,
    redeemable: Math.floor(session.balance / 1_000_000),
  };
}

export async function startRound(req, res) {
  const ip = clientIp(req);
  if (!(await rateLimit(`fm:rl:aer:round:${ip}`, 30, 3600))) {
    const error = new Error("The press needs a short break.");
    error.status = 429;
    throw error;
  }
  const { session } = await playerSession(req, res);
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

export async function finishRound(req, res, body) {
  const ip = clientIp(req);
  const { session } = await playerSession(req, res);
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
  if (wall < LIMITS.roundMinWallMs || wall > LIMITS.roundMaxWallMs || durationMs > wall + 8000) {
    const error = new Error("That round timing does not match a real press shift.");
    error.status = 400;
    throw error;
  }
  const expected = roundAer(body);
  if (Number(body.score) !== expected) {
    const error = new Error("Score must equal the Aer this shift earned.");
    error.status = 400;
    throw error;
  }
  if (!scoreLooksReal({ ...body, score: expected })) {
    const error = new Error("That score does not match a real press shift.");
    error.status = 400;
    throw error;
  }
  const caught = Math.floor(Number(body.caught) || 0);
  const gold = Math.floor(Number(body.gold) || 0);
  const power = Math.floor(Number(body.power) || 0);
  const seconds = Math.max(1, durationMs / 1000);
  if (caught / seconds > 6 || gold > 70 || power > 36 || gold > caught) {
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
  if ((session.extraSpins || 0) < RATES.extraSpinsPerDay) session.extraSpins = (session.extraSpins || 0) + 1;
  const dailyDone = noteDaily(session, {
    gold,
    caught,
    power,
    score: expected,
    combo: Math.floor(Number(body.combo) || 0),
  }, body.localDate);
  await saveSession(session);
  const gained = await credit(session, expected, "Catch round", ip);
  let dailyGain = 0;
  if (dailyDone) dailyGain = await credit(session, RATES.dailyChallenge, "Daily challenge", ip);
  const badgeGain = await checkBadges(session, ip);
  return {
    gained: gained + dailyGain + badgeGain,
    score: expected,
    balance: session.balance,
    dailyDone,
    spinsLeft: Math.max(0, 1 + (session.extraSpins || 0) - (session.spinsUsed || 0)),
  };
}

export async function startQuiz(req, res, body) {
  const ip = clientIp(req);
  if (!(await rateLimit(`fm:rl:aer:quiz:${ip}`, 20, 3600))) {
    const error = new Error("The quiz printer needs a short break.");
    error.status = 429;
    throw error;
  }
  const { session } = await playerSession(req, res);
  if ((session.quizRoundsToday || 0) >= RATES.quizRoundsPerDay) {
    const error = new Error("Today’s quiz rounds are done.");
    error.status = 429;
    throw error;
  }
  const dealt = dealQuiz({
    categories: body.categories,
    difficulty: body.difficulty,
    seen: session.quizSeen,
    count: 8,
  });
  if (dealt.length < 4) {
    const error = new Error("Pick at least one category with questions left.");
    error.status = 400;
    throw error;
  }
  const quizId = newId("q");
  await writeJson(`fm:aer:quiz:${quizId}`, {
    quizId,
    sessionId: session.id,
    startedAt: Date.now(),
    used: false,
    ids: dealt.map((item) => item.id),
  }, 60 * 30);
  return { quizId, questions: dealt.map(publicQuestion), categories: CATEGORIES };
}

export async function answerQuiz(req, res, body) {
  const { session } = await playerSession(req, res);
  const quiz = await readJson(`fm:aer:quiz:${body.quizId}`);
  if (!quiz || quiz.used || quiz.sessionId !== session.id) {
    const error = new Error("That quiz sheet is closed.");
    error.status = 400;
    throw error;
  }
  const index = Math.floor(Number(body.index));
  const choice = Math.floor(Number(body.choice));
  const answers = Array.isArray(quiz.answers) ? quiz.answers : [];
  if (index !== answers.length || index < 0 || index >= quiz.ids.length) {
    const error = new Error("Answer the questions in order.");
    error.status = 400;
    throw error;
  }
  const item = questionById(quiz.ids[index]);
  const timedOut = choice === -1;
  if (!item || (!timedOut && (choice < 0 || choice >= item.choices.length))) {
    const error = new Error("Pick one answer.");
    error.status = 400;
    throw error;
  }
  answers.push(timedOut ? -1 : choice);
  quiz.answers = answers;
  await writeJson(`fm:aer:quiz:${quiz.quizId}`, quiz, 60 * 30);
  return {
    correct: !timedOut && choice === item.answer,
    answer: item.answer,
    correctText: item.choices[item.answer],
    fact: item.fact || `The right answer is ${item.choices[item.answer]}.`,
  };
}

export async function finishQuiz(req, res, body) {
  const ip = clientIp(req);
  const { session } = await playerSession(req, res);
  const quiz = await readJson(`fm:aer:quiz:${body.quizId}`);
  if (!quiz || quiz.used || quiz.sessionId !== session.id) {
    const error = new Error("That quiz sheet is closed.");
    error.status = 400;
    throw error;
  }
  const stored = Array.isArray(quiz.answers) ? quiz.answers : [];
  const answers = stored.length === quiz.ids.length ? stored : (Array.isArray(body.answers) ? body.answers : []);
  if (answers.length !== quiz.ids.length) {
    const error = new Error("Send every quiz answer.");
    error.status = 400;
    throw error;
  }
  const elapsed = Date.now() - quiz.startedAt;
  if (elapsed < LIMITS.quizMinMs || elapsed < quiz.ids.length * LIMITS.quizMinPerQuestionMs) {
    const error = new Error("Read the questions. The printer noticed the speed-run.");
    error.status = 400;
    throw error;
  }
  let score = 0;
  let streak = 0;
  let bestStreak = 0;
  let raw = 0;
  for (let i = 0; i < quiz.ids.length; i += 1) {
    const ok = gradeAnswer(quiz.ids[i], answers[i]);
    if (ok == null) {
      const error = new Error("That quiz sheet is closed.");
      error.status = 400;
      throw error;
    }
    if (ok) {
      score += 1;
      streak += 1;
      bestStreak = Math.max(bestStreak, streak);
      raw += RATES.quizCorrect + (streak >= 3 ? RATES.quizStreak : 0);
    } else {
      streak = 0;
    }
  }
  if (!(await claimOnce(`fm:aer:quizused:${quiz.quizId}`, 60 * 30))) {
    const error = new Error("That quiz sheet is closed.");
    error.status = 400;
    throw error;
  }
  quiz.used = true;
  await writeJson(`fm:aer:quiz:${body.quizId}`, quiz, 60 * 30);
  session.quizRoundsToday = (session.quizRoundsToday || 0) + 1;
  session.quizStreak = bestStreak;
  session.quizSeen = [...new Set([...(session.quizSeen || []), ...quiz.ids])].slice(-2500);
  session.quizDay = session.day;
  const room = Math.max(0, RATES.quizDailyCap - (session.quizEarnedToday || 0));
  const want = Math.min(raw, room);
  session.quizEarnedToday = (session.quizEarnedToday || 0) + want;
  await saveSession(session);
  let gained = await credit(session, want, "Quiz round", ip);
  gained += await awardBadge(session, "quiz", ip);
  return { score, total: quiz.ids.length, streak: bestStreak, gained, balance: session.balance };
}

export async function claimSpin(req, res) {
  const ip = clientIp(req);
  const { session } = await playerSession(req, res);
  if (!(await rateLimit(`fm:rl:aer:spin:sess:${session.id}`, 8, 3600))) {
    const error = new Error("The spin wheel needs a pause.");
    error.status = 429;
    throw error;
  }
  const allowed = 1 + (session.extraSpins || 0);
  if ((session.spinsUsed || 0) >= allowed) {
    const error = new Error("No free spins left today. A credited press round can earn an extra spin.");
    error.status = 429;
    throw error;
  }
  const prize = pickSpinPrize((max) => randomInt(max));
  session.spinsUsed = (session.spinsUsed || 0) + 1;
  session.spinDay = session.day;
  session.spinPrize = { id: prize.id, label: prize.label, aer: prize.aer, index: prize.index };
  await saveSession(session);
  const gained = await credit(session, prize.aer, `Spin: ${prize.label}`, ip, true);
  const badgeGain = await awardBadge(session, "spin", ip);
  return {
    prize: session.spinPrize,
    gained: gained + badgeGain,
    prizeAer: gained,
    balance: session.balance,
    spinsLeft: Math.max(0, allowed - session.spinsUsed),
    odds: publicSpinOdds(),
  };
}

export async function creditHeroClicks(req, res, body) {
  const ip = clientIp(req);
  const clicks = Math.floor(Number(body.clicks) || 0);
  const spanMs = Math.max(0, Math.floor(Number(body.spanMs) || 0));
  if (clicks < 1 || clicks > 8) {
    const error = new Error("That click burst was ignored.");
    error.status = 429;
    throw error;
  }
  // People can tap several times in one short batch. Reject only machine-speed bursts.
  if (clicks >= 5 && spanMs < (clicks - 1) * 50) {
    const error = new Error("That click burst was ignored.");
    error.status = 429;
    throw error;
  }
  if (!(await rateLimit(`fm:rl:aer:hero:${ip}`, 180, 60))) {
    const error = new Error("Easy on the token. Try again in a moment.");
    error.status = 429;
    throw error;
  }
  const { session } = await playerSession(req, res);
  if (!(await rateLimit(`fm:rl:aer:hero:sess:${session.id}`, 180, 60))) {
    const error = new Error("Easy on the token. Try again in a moment.");
    error.status = 429;
    throw error;
  }
  return withLedgerLock(session.id, async () => {
    const fresh = rollDay((await loadSession(session.id)) || session);
    const stampKey = `fm:aer:hero:${fresh.id}`;
    const now = Date.now();
    const recent = ((await redis(["LRANGE", stampKey, "0", "8"])) || [])
      .map((value) => Number(value))
      .filter((value) => now - value < 1000);
    const rateRoom = Math.max(0, 3 - recent.length);
    const dayRoom = Math.max(0, RATES.heroClicksPerDay - (fresh.heroClicksToday || 0));
    const clickRoom = Math.max(0, RATES.heroClickDailyCap - (fresh.heroClickEarnedToday || 0));
    const dailyRoom = Math.max(0, RATES.dailyCap - (fresh.earnedToday || 0));
    const ipKey = `fm:aer:ip:${ip}:${fresh.day}`;
    const ipEarned = Number((await redis(["GET", ipKey])) || 0);
    const ipRoom = Math.max(0, RATES.ipDailyCap - ipEarned);
    const allowed = Math.min(
      clicks,
      rateRoom,
      dayRoom,
      Math.floor(clickRoom / RATES.heroClick),
      Math.floor(dailyRoom / RATES.heroClick),
      Math.floor(ipRoom / RATES.heroClick),
    );
    const clickCapped = dayRoom <= 0 || clickRoom < RATES.heroClick;
    const dailyCapped = dailyRoom < RATES.heroClick || ipRoom < RATES.heroClick;
    const capNote = clickCapped
      ? "Daily click cap reached, go play for more Aer"
      : dailyCapped
        ? "No Aer for this. The daily Aer cap is full."
        : "";
    if (!allowed) {
      return {
        gained: 0,
        credited: 0,
        capped: Boolean(capNote),
        heroClicksToday: fresh.heroClicksToday || 0,
        heroClicksCap: RATES.heroClicksPerDay,
        earnedToday: fresh.earnedToday || 0,
        dailyCap: RATES.dailyCap,
        balance: fresh.balance,
        note: capNote,
      };
    }
    const gained = await grantCredit(fresh, allowed * RATES.heroClick, "Hero token click", ip);
    const credited = Math.floor(gained / RATES.heroClick);
    fresh.heroClicksToday = (fresh.heroClicksToday || 0) + credited;
    fresh.heroClickEarnedToday = (fresh.heroClickEarnedToday || 0) + credited * RATES.heroClick;
    await saveSession(fresh);
    for (let i = 0; i < credited; i += 1) {
      await redis(["LPUSH", stampKey, String(now)]);
    }
    await redis(["LTRIM", stampKey, "0", "8"]);
    await redis(["EXPIRE", stampKey, "4"]);
    const reachedClickCap = (fresh.heroClicksToday || 0) >= RATES.heroClicksPerDay
      || (fresh.heroClickEarnedToday || 0) >= RATES.heroClickDailyCap;
    return {
      gained,
      credited,
      capped: reachedClickCap,
      heroClicksToday: fresh.heroClicksToday || 0,
      heroClicksCap: RATES.heroClicksPerDay,
      earnedToday: fresh.earnedToday || 0,
      dailyCap: RATES.dailyCap,
      balance: fresh.balance,
      note: reachedClickCap ? "Daily click cap reached, go play for more Aer" : "",
    };
  });
}

export async function creditSiteClicks(req, res, body) {
  const ip = clientIp(req);
  const keys = Array.isArray(body.keys) ? body.keys.map((key) => String(key || "").slice(0, 80)).filter(Boolean) : [];
  const spanMs = Math.max(0, Math.floor(Number(body.spanMs) || 0));
  if (!keys.length || keys.length > 8) {
    const error = new Error("That click burst was ignored.");
    error.status = 429;
    throw error;
  }
  // Human taps can land close together. Reject only machine-speed bursts.
  if (keys.length >= 5 && spanMs < (keys.length - 1) * 50) {
    const error = new Error("That click burst was ignored.");
    error.status = 429;
    throw error;
  }
  if (!(await rateLimit(`fm:rl:aer:site:${ip}`, 240, 60))) {
    const error = new Error("Easy on the clicks. Try again in a moment.");
    error.status = 429;
    throw error;
  }
  const { session } = await playerSession(req, res);
  if (!(await rateLimit(`fm:rl:aer:site:sess:${session.id}`, 240, 60))) {
    const error = new Error("This ledger already sent enough clicks.");
    error.status = 429;
    throw error;
  }
  const stampKey = `fm:aer:site:${session.id}`;
  const seenKey = `fm:aer:sitekeys:${session.id}`;
  const now = Date.now();
  const recent = ((await redis(["LRANGE", stampKey, "0", "12"])) || [])
    .map((value) => Number(value))
    .filter((value) => now - value < 1000);
  const recentKeys = new Set(((await redis(["LRANGE", seenKey, "0", "20"])) || []).map(String));
  const unique = [];
  for (const key of keys) {
    if (recentKeys.has(key) || unique.includes(key)) continue;
    unique.push(key);
  }
  const rateRoom = Math.max(0, 4 - recent.length);
  const allowedKeys = unique.slice(0, rateRoom);
  if (!allowedKeys.length) {
    const capped = (session.earnedToday || 0) >= RATES.dailyCap;
    return {
      gained: 0,
      credited: 0,
      capped,
      balance: session.balance,
      earnedToday: session.earnedToday || 0,
      dailyCap: RATES.dailyCap,
      note: capped ? "No Aer for this. The daily Aer cap is full." : "",
    };
  }
  const gained = await credit(session, allowedKeys.length * RATES.siteClick, "Site click", ip);
  const credited = Math.floor(gained / RATES.siteClick);
  session.siteClicksToday = (session.siteClicksToday || 0) + credited;
  await saveSession(session);
  for (let i = 0; i < credited; i += 1) {
    await redis(["LPUSH", stampKey, String(now)]);
    await redis(["LPUSH", seenKey, allowedKeys[i]]);
  }
  await redis(["LTRIM", stampKey, "0", "12"]);
  await redis(["EXPIRE", stampKey, "4"]);
  await redis(["LTRIM", seenKey, "0", "20"]);
  await redis(["EXPIRE", seenKey, "3"]);
  const capped = gained < allowedKeys.length * RATES.siteClick || (session.earnedToday || 0) >= RATES.dailyCap;
  return {
    gained,
    credited,
    capped,
    balance: session.balance,
    earnedToday: session.earnedToday || 0,
    dailyCap: RATES.dailyCap,
    heroClicksToday: session.heroClicksToday || 0,
    heroClicksCap: RATES.heroClicksPerDay,
    note: capped ? "No Aer for this. The daily Aer cap is full." : "",
  };
}

export async function claimPrint(req, res) {
  const ip = clientIp(req);
  if (!(await rateLimit(`fm:rl:aer:print:${ip}`, 16, 3600))) {
    const error = new Error("The print counter needs a pause.");
    error.status = 429;
    throw error;
  }
  const { session } = await playerSession(req, res);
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

export async function startFlipRound(req, res) {
  const { session } = await playerSession(req, res);
  await guardGame(clientIp(req), session.id, "flip", 40);
  return startFlip(session);
}

export async function playFlipRound(req, res, body) {
  const ip = clientIp(req);
  const { session } = await playerSession(req, res);
  const result = await playFlip(session, body);
  let gained = 0;
  if (result.win) {
    const room = Math.max(0, RATES.flipDailyCap - (session.flipEarnedToday || 0));
    const want = Math.min(result.aer, room);
    session.flipEarnedToday = (session.flipEarnedToday || 0) + want;
    await saveSession(session);
    gained = await credit(session, want, "Coin flip streak", ip);
  }
  return { ...result, gained, balance: session.balance };
}

export async function startStackRound(req, res) {
  const { session } = await playerSession(req, res);
  await guardGame(clientIp(req), session.id, "stack", 30);
  return startStack(session);
}

export async function finishStackRound(req, res, body) {
  const ip = clientIp(req);
  const { session } = await playerSession(req, res);
  const result = await finishStack(session, body);
  const room = Math.max(0, RATES.stackDailyCap - (session.stackEarnedToday || 0));
  const want = Math.min(result.aer, room);
  session.stackEarnedToday = (session.stackEarnedToday || 0) + want;
  await saveSession(session);
  const gained = await credit(session, want, "Stack the MUNY", ip);
  return { ...result, gained, balance: session.balance };
}

export async function creditPrize(accountId, amount, reason) {
  if (!aerReady() || !/^a[a-z0-9]{16,48}$/i.test(String(accountId || ""))) return 0;
  let session = await loadSession(accountId);
  if (session?.mergedInto) session = await loadSession(session.mergedInto);
  if (!session) {
    session = blankSession(accountId, "contest");
    await saveSession(session);
  }
  return credit(session, amount, reason, session.ip || "contest", true);
}

export async function creditGalleryPost(sessionId, ip) {
  if (!aerReady() || !sessionId) return 0;
  const session = await loadSession(sessionId);
  if (!session || session.mergedInto) return 0;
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

export async function requireAccountSession(req, res) {
  const { player, session } = await playerSession(req, res);
  if (player.kind !== "account") {
    const error = new Error("Sign in to redeem. Guest Aer stays banked until you sign in.");
    error.status = 403;
    throw error;
  }
  return session;
}

export { loadSession, saveSession, playerSession };
