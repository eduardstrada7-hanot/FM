import { createHash } from "node:crypto";
import { creditPrize } from "./aer.js";
import { ensurePlayer, loadAccount } from "./auth.js";
import { clientIp, cleanText } from "./guard.js";
import { rateLimit, readJson, redis, redisConfigured, withLock, writeJson } from "./redis.js";

const PRIZES = [1_000_000, 500_000, 200_000];
const MIN_AGE_MS = 24 * 60 * 60 * 1000;
const ARCHIVE_KEY = "fm:contest:archive";

function env(name) {
  return (process.env[name] || "").trim();
}

function memoryMode() {
  return process.env.AER_DEV_MEMORY === "true" && process.env.VERCEL !== "1";
}

function nyParts(date = new Date()) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    weekday: "short",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date).map((part) => [part.type, part.value]));
  return {
    weekday: parts.weekday,
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour: Number(parts.hour),
    minute: Number(parts.minute),
    second: Number(parts.second),
  };
}

function utcForNy(year, month, day, hour, minute) {
  let guess = Date.UTC(year, month - 1, day, hour, minute, 0);
  for (let i = 0; i < 4; i += 1) {
    const shown = nyParts(new Date(guess));
    const shownUtc = Date.UTC(shown.year, shown.month - 1, shown.day, shown.hour, shown.minute, shown.second);
    const wanted = Date.UTC(year, month - 1, day, hour, minute, 0);
    guess += wanted - shownUtc;
  }
  return guess;
}

function addNyDays(year, month, day, days) {
  const utc = Date.UTC(year, month - 1, day + days);
  const next = new Date(utc);
  return { year: next.getUTCFullYear(), month: next.getUTCMonth() + 1, day: next.getUTCDate() };
}

function weekdayIndex(label) {
  return ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(label);
}

export function contestWindow(now = new Date()) {
  const parts = nyParts(now);
  const dow = weekdayIndex(parts.weekday);
  let daysUntilSunday = (7 - dow) % 7;
  if (dow === 0 && (parts.hour > 20 || (parts.hour === 20 && (parts.minute > 0 || parts.second > 0)) || (parts.hour === 20 && parts.minute === 0 && parts.second === 0 && now.getTime() >= utcForNy(parts.year, parts.month, parts.day, 20, 0)))) {
    daysUntilSunday = 7;
  } else if (dow === 0 && parts.hour >= 20) {
    const closeToday = utcForNy(parts.year, parts.month, parts.day, 20, 0);
    if (now.getTime() >= closeToday) daysUntilSunday = 7;
  }
  const closeDay = addNyDays(parts.year, parts.month, parts.day, daysUntilSunday);
  const closesAt = utcForNy(closeDay.year, closeDay.month, closeDay.day, 20, 0);
  const startDay = addNyDays(closeDay.year, closeDay.month, closeDay.day, -7);
  const startsAt = utcForNy(startDay.year, startDay.month, startDay.day, 20, 0);
  const weekId = `${closeDay.year}-${String(closeDay.month).padStart(2, "0")}-${String(closeDay.day).padStart(2, "0")}`;
  return { weekId, startsAt, closesAt };
}

function previousWindow(now = new Date()) {
  const current = contestWindow(now);
  return contestWindow(new Date(current.startsAt - 1000));
}

export function contestEnvEnabled() {
  return env("CONTEST_ENABLED") !== "false";
}

export async function contestKilled() {
  if (!contestEnvEnabled()) return true;
  return (await redis(["GET", "fm:contest:kill"])) === "1";
}

async function audit(entry) {
  await redis(["LPUSH", "fm:contest:audit", JSON.stringify({ at: Date.now(), ...entry })]);
  await redis(["LTRIM", "fm:contest:audit", "0", "199"]);
}

export async function listAudit() {
  const rows = (await redis(["LRANGE", "fm:contest:audit", "0", "49"])) || [];
  return rows.map((row) => {
    try { return JSON.parse(row); } catch { return null; }
  }).filter(Boolean);
}

function deviceKey(req) {
  const raw = `${req.headers["user-agent"] || ""}|${req.headers["accept-language"] || ""}`;
  return createHash("sha256").update(raw).digest("hex").slice(0, 24);
}

export const BILL_LIFE_MS = 45 * 24 * 60 * 60 * 1000;

export function billExpired(bill, now = Date.now()) {
  const at = Number(bill?.at) || 0;
  return !at || now - at >= BILL_LIFE_MS;
}

export function billTtlSeconds(bill, now = Date.now()) {
  const at = Number(bill?.at) || now;
  return Math.max(0, Math.ceil((at + BILL_LIFE_MS - now) / 1000));
}

export function billDaysLeft(bill, now = Date.now()) {
  const at = Number(bill?.at) || 0;
  if (!at) return 0;
  return Math.max(0, Math.ceil((at + BILL_LIFE_MS - now) / (24 * 60 * 60 * 1000)));
}

export async function saveBillRecord(bill) {
  const ttl = billTtlSeconds(bill);
  if (!bill?.id || ttl <= 0) {
    if (bill?.id) await redis(["DEL", `fm:bill:${bill.id}`]);
    return false;
  }
  await redis(["SET", `fm:bill:${bill.id}`, JSON.stringify(bill), "EX", String(ttl)]);
  return true;
}

async function loadBill(id) {
  const raw = await redis(["GET", `fm:bill:${id}`]);
  if (!raw) return null;
  try {
    const bill = JSON.parse(raw);
    if (billExpired(bill)) return null;
    return bill;
  } catch {
    return null;
  }
}

async function saveBill(bill) {
  await saveBillRecord(bill);
}

export async function rememberEntry(bill) {
  const weekId = bill.weekId || contestWindow(new Date(bill.at || Date.now())).weekId;
  await redis(["LPUSH", `fm:contest:entries:${weekId}`, bill.id]);
  await redis(["EXPIRE", `fm:contest:entries:${weekId}`, String(60 * 60 * 24 * 60)]);
}

export async function publicContest(playerId = "") {
  if (!redisConfigured()) {
    return { configured: false, enabled: false, closesAt: contestWindow().closesAt, winners: [], archive: [] };
  }
  await closeDueWeeks({ source: "read" });
  const window = contestWindow();
  const latestId = String(((await redis(["LRANGE", ARCHIVE_KEY, "0", "0"])) || [])[0] || "");
  const latest = latestId ? await readJson(`fm:contest:result:${latestId}`) : null;
  const archiveIds = (await redis(["LRANGE", ARCHIVE_KEY, "0", "23"])) || [];
  const archive = [];
  for (const id of archiveIds) {
    const row = await readJson(`fm:contest:result:${id}`);
    if (row) archive.push(row);
  }
  return {
    configured: true,
    enabled: !(await contestKilled()),
    weekId: window.weekId,
    startsAt: window.startsAt,
    closesAt: window.closesAt,
    closeLabel: "Sunday 8:00 PM America/New_York",
    prizes: { first: PRIZES[0], second: PRIZES[1], third: PRIZES[2] },
    winners: latest?.winners || [],
    winnersWeek: latest?.weekId || "",
    archive,
    viewer: playerId || "",
    rules: "Free to enter. No purchase. One vote per signed-in account. Aer has no cash value. Prizes are 1,000,000 Aer for first, 500,000 for second, and 200,000 for third. Reported bills under review cannot win.",
  };
}

export async function castVote(req, res, body) {
  const player = await ensurePlayer(req, res);
  if (!player || player.kind !== "account") {
    const error = new Error("Sign in to vote.");
    error.status = 401;
    throw error;
  }
  const id = cleanText(body.id, 40);
  const dir = body.dir === "down" ? "down" : body.dir === "up" ? "up" : "";
  if (!id || !dir) {
    const error = new Error("Pick up or down.");
    error.status = 400;
    throw error;
  }
  const ip = clientIp(req);
  if (!(await rateLimit(`fm:rl:vote:${player.id}`, 40, 3600)) || !(await rateLimit(`fm:rl:voteip:${ip}`, 80, 3600))) {
    const error = new Error("Easy on the votes. Try again later.");
    error.status = 429;
    throw error;
  }
  const account = await loadAccount(player.id);
  const createdAt = Number(account?.createdAt || player.createdAt || 0);
  if (!memoryMode() && (!createdAt || Date.now() - createdAt < MIN_AGE_MS)) {
    const error = new Error("New accounts can vote after 24 hours.");
    error.status = 403;
    throw error;
  }
  const bill = await loadBill(id);
  if (!bill || bill.removed) {
    const error = new Error("That bill already left the wall.");
    error.status = 404;
    throw error;
  }
  if (bill.ownerId && bill.ownerId === player.id) {
    const error = new Error("You cannot vote on your own bill.");
    error.status = 403;
    throw error;
  }
  const voteKey = `fm:vote:${id}:${player.id}`;
  const previous = String((await redis(["GET", voteKey])) || "");
  if (previous === dir) {
    return { up: bill.up || 0, down: bill.down || 0, net: (bill.up || 0) - (bill.down || 0), mine: dir };
  }
  const ipVoters = `fm:voteip:${id}:${ip}`;
  const deviceVoters = `fm:votedev:${id}:${deviceKey(req)}`;
  if (!previous) {
    const ipCount = Number(await redis(["GET", ipVoters]) || 0);
    const deviceCount = Number(await redis(["GET", deviceVoters]) || 0);
    if (ipCount >= 4 || deviceCount >= 3) {
      const error = new Error("This network already sent enough votes for that bill.");
      error.status = 429;
      throw error;
    }
  }
  if (previous === "up") bill.up = Math.max(0, (bill.up || 0) - 1);
  if (previous === "down") bill.down = Math.max(0, (bill.down || 0) - 1);
  if (dir === "up") bill.up = (bill.up || 0) + 1;
  else bill.down = (bill.down || 0) + 1;
  bill.likes = (bill.up || 0) - (bill.down || 0);
  await redis(["SET", voteKey, dir, "EX", String(60 * 60 * 24 * 45)]);
  if (!previous) {
    await redis(["INCR", ipVoters]);
    await redis(["EXPIRE", ipVoters, String(60 * 60 * 24 * 14)]);
    await redis(["INCR", deviceVoters]);
    await redis(["EXPIRE", deviceVoters, String(60 * 60 * 24 * 14)]);
  }
  await saveBill(bill);
  return { up: bill.up || 0, down: bill.down || 0, net: bill.likes, mine: dir };
}

export async function myVote(billId, playerId) {
  if (!playerId) return "";
  return String((await redis(["GET", `fm:vote:${billId}:${playerId}`])) || "");
}

function rankBills(bills) {
  return bills.slice().sort((a, b) => {
    const netA = (a.up || 0) - (a.down || 0);
    const netB = (b.up || 0) - (b.down || 0);
    if (netB !== netA) return netB - netA;
    return (a.at || 0) - (b.at || 0);
  });
}

function pickWinners(bills) {
  const winners = [];
  const used = new Set();
  for (const bill of rankBills(bills)) {
    if (!bill.ownerId || bill.ownerKind !== "account") continue;
    if (bill.removed || bill.underReview) continue;
    if (used.has(bill.ownerId)) continue;
    used.add(bill.ownerId);
    winners.push({
      place: winners.length + 1,
      billId: bill.id,
      nickname: bill.nickname,
      ownerId: bill.ownerId,
      thumb: bill.thumb,
      up: bill.up || 0,
      down: bill.down || 0,
      net: (bill.up || 0) - (bill.down || 0),
      at: bill.at,
      prize: PRIZES[winners.length],
    });
    if (winners.length === 3) break;
  }
  return winners;
}

async function billsForWeek(weekId) {
  const ids = (await redis(["LRANGE", `fm:contest:entries:${weekId}`, "0", "399"])) || [];
  const bills = [];
  for (const id of [...new Set(ids)]) {
    const bill = await loadBill(id);
    if (bill) bills.push(bill);
  }
  return bills;
}

async function payWinners(result, source) {
  if (await contestKilled()) {
    result.paid = false;
    result.held = true;
    await audit({ kind: "hold", weekId: result.weekId, source, note: "Contest payouts are paused." });
    return result;
  }
  for (const winner of result.winners) {
    const paidKey = `fm:contest:paid:${result.weekId}:${winner.ownerId}`;
    const already = await redis(["GET", paidKey]);
    if (already) {
      winner.credited = Number(already) || winner.prize;
      continue;
    }
    const granted = await creditPrize(winner.ownerId, winner.prize, `Weekly bill contest ${result.weekId} place ${winner.place}`);
    if (granted) await redis(["SET", paidKey, String(granted), "EX", String(60 * 60 * 24 * 400)]);
    winner.credited = granted;
    await audit({
      kind: "prize",
      weekId: result.weekId,
      source,
      place: winner.place,
      billId: winner.billId,
      ownerId: winner.ownerId,
      amount: granted,
    });
  }
  result.paid = true;
  result.held = false;
  return result;
}

export async function closeWeek(weekId, { source = "cron", force = false } = {}) {
  if (!redisConfigured()) return { closed: false, reason: "offline" };
  return withLock(`fm:contest:close:${weekId}`, async () => {
    const existing = await readJson(`fm:contest:result:${weekId}`);
    if (existing?.held && !(await contestKilled())) {
      const owners = (await readJson(`fm:contest:owners:${weekId}`)) || [];
      const winners = (existing.winners || []).map((winner) => ({
        ...winner,
        ownerId: owners.find((row) => row.place === winner.place)?.ownerId || "",
      }));
      let paid = await payWinners({ ...existing, winners }, source);
      const publicResult = {
        ...paid,
        winners: paid.winners.map(({ ownerId, ...rest }) => rest),
      };
      await writeJson(`fm:contest:result:${weekId}`, publicResult, 60 * 60 * 24 * 400);
      return { closed: true, idempotent: true, paidHeld: true, result: publicResult };
    }
    if (existing) return { closed: true, idempotent: true, result: existing };
    const closesAt = utcGuess(weekId);
    if (!force && Date.now() < closesAt) {
      return { closed: false, reason: "open", weekId };
    }
    const winners = pickWinners(await billsForWeek(weekId));
    let result = {
      weekId,
      closedAt: Date.now(),
      source,
      winners: winners.map((winner) => ({ ...winner, ownerId: winner.ownerId })),
    };
    result = await payWinners(result, source);
    const publicResult = {
      ...result,
      winners: result.winners.map(({ ownerId, ...rest }) => rest),
    };
    await writeJson(`fm:contest:result:${weekId}`, publicResult, 60 * 60 * 24 * 400);
    await writeJson(`fm:contest:owners:${weekId}`, result.winners.map((winner) => ({ place: winner.place, ownerId: winner.ownerId, billId: winner.billId })), 60 * 60 * 24 * 400);
    const archive = (await redis(["LRANGE", ARCHIVE_KEY, "0", "51"])) || [];
    if (!archive.includes(weekId)) await redis(["LPUSH", ARCHIVE_KEY, weekId]);
    await redis(["LTRIM", ARCHIVE_KEY, "0", "51"]);
    await audit({ kind: "close", weekId, source, winners: publicResult.winners.map((winner) => winner.billId) });
    return { closed: true, idempotent: false, result: publicResult };
  }, 30);
}

function utcGuess(weekId) {
  const [year, month, day] = String(weekId).split("-").map(Number);
  return utcForNy(year, month, day, 20, 0);
}

export function contestSettleDue(now = new Date()) {
  const due = previousWindow(now);
  const parts = nyParts(now);
  return {
    due: now.getTime() >= due.closesAt,
    weekId: due.weekId,
    closesAt: due.closesAt,
    nyWeekday: parts.weekday,
    nyHour: parts.hour,
    sundayEvening: parts.weekday === "Sun" && parts.hour >= 20,
  };
}

export async function closeDueWeeks({ source = "cron" } = {}) {
  if (!redisConfigured()) return { closed: [] };
  const due = previousWindow();
  // A week stays open until Sunday 8:00 PM America/New_York. After that, any
  // later cron or page read can settle it. A second run does not pay twice.
  if (Date.now() < due.closesAt) return { closed: [], open: contestWindow(), settle: contestSettleDue() };
  const closed = [];
  for (let i = 3; i >= 0; i -= 1) {
    const window = contestWindow(new Date(due.closesAt - i * 7 * 24 * 60 * 60 * 1000 - 1000));
    if (Date.now() < window.closesAt) continue;
    const existing = await readJson(`fm:contest:result:${window.weekId}`);
    if (existing && !existing.held) {
      closed.push({ closed: true, idempotent: true, result: existing });
      continue;
    }
    if (existing?.held && (await contestKilled())) {
      closed.push({ closed: true, idempotent: true, result: existing });
      continue;
    }
    const entries = (await redis(["LRANGE", `fm:contest:entries:${window.weekId}`, "0", "0"])) || [];
    if (!entries.length && window.weekId !== due.weekId) continue;
    const outcome = await closeWeek(window.weekId, { source });
    closed.push(outcome);
  }
  return { closed, open: contestWindow(), settle: contestSettleDue() };
}

export async function setContestKill(on, source = "admin") {
  if (on) await redis(["SET", "fm:contest:kill", "1"]);
  else await redis(["DEL", "fm:contest:kill"]);
  await audit({ kind: on ? "kill" : "unkill", source });
  return { killed: on || !contestEnvEnabled() };
}

export async function overrideWinners(weekId, billIds, source = "admin") {
  return withLock(`fm:contest:close:${weekId}`, async () => {
    const bills = [];
    for (const id of billIds.slice(0, 3)) {
      const bill = await loadBill(cleanText(id, 40));
      if (bill) bills.push(bill);
    }
    const winners = pickWinners(bills);
    let result = { weekId, closedAt: Date.now(), source, override: true, winners };
    result = await payWinners(result, source);
    const publicResult = {
      ...result,
      winners: result.winners.map(({ ownerId, ...rest }) => rest),
    };
    await writeJson(`fm:contest:result:${weekId}`, publicResult, 60 * 60 * 24 * 400);
    await writeJson(`fm:contest:owners:${weekId}`, result.winners.map((winner) => ({ place: winner.place, ownerId: winner.ownerId, billId: winner.billId })), 60 * 60 * 24 * 400);
    const archive = (await redis(["LRANGE", ARCHIVE_KEY, "0", "51"])) || [];
    if (!archive.includes(weekId)) await redis(["LPUSH", ARCHIVE_KEY, weekId]);
    await audit({ kind: "override", weekId, source, winners: publicResult.winners.map((winner) => winner.billId) });
    return publicResult;
  }, 30);
}

export function cronAuthorized(req) {
  const secret = env("CRON_SECRET");
  const header = String(req.headers.authorization || "");
  if (secret && header === `Bearer ${secret}`) return true;
  if (secret && String(req.headers["x-cron-secret"] || "") === secret) return true;
  if (!secret && memoryMode()) return true;
  return false;
}
