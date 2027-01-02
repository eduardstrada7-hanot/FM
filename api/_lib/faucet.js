import { randomBytes } from "node:crypto";
import { addressMatchesNetwork } from "./address.js";
import { debitRedeem, refundRedeem, requireAccountSession, saveSession } from "./aer.js";
import { clientIp } from "./guard.js";
import { explorerBase, faucetNetwork, faucetSendReady, mainnetAllowed, sendFm } from "./payout.js";
import { aerPerRedeem, FM_PER_REDEEM, LIMITS } from "./rates.js";
import { rateLimit, readJson, redis, writeJson } from "./redis.js";

function env(name) {
  return (process.env[name] || "").trim();
}

function dayKey() {
  return new Date().toISOString().slice(0, 10);
}

function payKey(id) {
  return `fm:pay:${id}`;
}

export function faucetOpenDate() {
  const raw = env("FAUCET_OPEN_DATE") || "2027-02-01";
  return /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : "2027-02-01";
}

export function faucetDateOpen(now = new Date()) {
  return now.toISOString().slice(0, 10) >= faucetOpenDate();
}

export function faucetOpenLabel(date = faucetOpenDate()) {
  const [year, month] = date.split("-").map(Number);
  const name = new Date(Date.UTC(year, month - 1, 1)).toLocaleString("en-US", { month: "long", timeZone: "UTC" });
  return `Faucet opens ${name} ${year}`;
}

export function faucetStatus() {
  const network = faucetNetwork();
  const enabled = env("FAUCET_ENABLED") === "true";
  const dateOpen = faucetDateOpen();
  const sendReady = dateOpen && faucetSendReady();
  return {
    network,
    enabled,
    sendReady,
    dateOpen,
    openDate: faucetOpenDate(),
    openLabel: faucetOpenLabel(),
    manualApproval: env("FAUCET_MANUAL_APPROVAL") === "true",
    mainnetBlocked: network === "mainnet" && !mainnetAllowed(),
    opensSoon: !sendReady,
    rate: { aer: aerPerRedeem(), fm: FM_PER_REDEEM },
    explorer: explorerBase(network),
    minAccountAgeHours: (() => {
      const raw = env("FAUCET_MIN_ACCOUNT_AGE_HOURS");
      const hours = raw === "" ? 24 : Number(raw);
      return Number.isFinite(hours) ? Math.max(0, hours) : 24;
    })(),
  };
}

function minAgeMs() {
  const raw = env("FAUCET_MIN_ACCOUNT_AGE_HOURS");
  const hours = raw === "" ? 24 : Number(raw);
  return (Number.isFinite(hours) ? Math.max(0, hours) : 24) * 60 * 60 * 1000;
}

async function savePayout(record) {
  await writeJson(payKey(record.id), record, 60 * 60 * 24 * 90);
  await redis(["LPUSH", "fm:pay:index", record.id]);
  await redis(["LTRIM", "fm:pay:index", "0", "199"]);
}

export async function readPayout(id) {
  return readJson(payKey(id));
}

export function publicPayout(record) {
  if (!record) return null;
  return {
    id: record.id,
    status: record.status,
    aer: record.aer,
    fm: record.fm,
    address: record.address,
    createdAt: record.createdAt,
    txHash: record.txHash || "",
    explorer: record.explorer || "",
    network: record.network || "",
    note: record.note || "",
  };
}

export async function listPayouts() {
  const ids = (await redis(["LRANGE", "fm:pay:index", "0", "49"])) || [];
  const rows = [];
  for (const id of ids) {
    const row = await readPayout(id);
    if (row) rows.push(row);
  }
  return rows;
}

async function budgetOk(address, fmAmount) {
  const budget = Number(env("FAUCET_DAILY_BUDGET_FM") || 0);
  if (!(budget > 0)) return false;
  const day = dayKey();
  const globalUsed = Number(await redis(["GET", `fm:pay:global:${day}`]) || 0);
  const addrUsed = Number(await redis(["GET", `fm:pay:addr:${address}:${day}`]) || 0);
  const addrCap = Math.min(budget, Number(env("FAUCET_ADDRESS_DAILY_FM") || 20) || 20);
  return globalUsed + fmAmount <= budget && addrUsed + fmAmount <= addrCap;
}

async function addBudget(address, fmAmount) {
  const day = dayKey();
  await redis(["INCRBY", `fm:pay:global:${day}`, String(fmAmount)]);
  await redis(["EXPIRE", `fm:pay:global:${day}`, String(60 * 60 * 48)]);
  await redis(["INCRBY", `fm:pay:addr:${address}:${day}`, String(fmAmount)]);
  await redis(["EXPIRE", `fm:pay:addr:${address}:${day}`, String(60 * 60 * 48)]);
}

async function settle(record) {
  if (record.status === "paid" && record.txHash) return record;
  if (!faucetDateOpen()) {
    record.status = "pending";
    record.note = faucetOpenLabel();
    await savePayout(record);
    return record;
  }
  if (!faucetSendReady()) {
    record.status = "pending";
    record.note = "The faucet opens soon. This redeem is queued.";
    await savePayout(record);
    return record;
  }
  if (env("FAUCET_MANUAL_APPROVAL") === "true" && record.status !== "approved") {
    record.status = "review";
    record.note = "This redeem is waiting for a manual check.";
    await savePayout(record);
    return record;
  }
  if (!(await budgetOk(record.address, record.fm))) {
    record.status = "pending";
    record.note = "Today’s faucet budget is used up. The redeem stays queued.";
    await savePayout(record);
    return record;
  }
  record.status = "sending";
  await savePayout(record);
  try {
    const sent = await sendFm({ address: record.address, fmAmount: record.fm });
    record.status = "paid";
    record.txHash = sent.hash;
    record.explorer = sent.explorer;
    record.network = sent.network;
    record.note = "Sent.";
    await addBudget(record.address, record.fm);
    await savePayout(record);
    return record;
  } catch (error) {
    record.status = "failed";
    record.note = error.message || "The faucet printer jammed.";
    await savePayout(record);
    await refundRedeem(record.sessionId, record.aer, "Redeem refund");
    return record;
  }
}

export async function redeem(req, res, body) {
  const ip = clientIp(req);
  if (!(await rateLimit(`fm:rl:redeem:ip:${ip}`, 4, 86400))) {
    const error = new Error("This network already asked the faucet enough today.");
    error.status = 429;
    throw error;
  }
  const session = await requireAccountSession(req, res);
  const idem = String(body.idempotencyKey || "").slice(0, 180);
  if (idem) {
    const existingId = await redis(["GET", `fm:pay:idem:${session.id}:${idem}`]);
    if (existingId) return readPayout(existingId);
  }
  if (!faucetDateOpen()) {
    const error = new Error(faucetOpenLabel());
    error.status = 403;
    throw error;
  }
  const network = faucetNetwork();
  if (network === "mainnet" && !mainnetAllowed()) {
    const error = new Error("Mainnet sends stay locked until FAUCET_ALLOW_MAINNET=true.");
    error.status = 403;
    throw error;
  }
  const checked = addressMatchesNetwork(body.address, network);
  if (!checked.ok) {
    const error = new Error(checked.error);
    error.status = 400;
    throw error;
  }
  const ageNeed = minAgeMs();
  if (Date.now() - session.createdAt < ageNeed) {
    const error = new Error("This Aer ledger is too new to redeem. Come back after the waiting period.");
    error.status = 403;
    throw error;
  }
  if (session.lastRedeemAt && Date.now() - session.lastRedeemAt < LIMITS.redeemCooldownMs) {
    const error = new Error("The faucet cooldown is still running.");
    error.status = 429;
    throw error;
  }
  const cost = aerPerRedeem();
  if (session.balance < cost) {
    const error = new Error("Redeem needs a full 1,000,000 Aer.");
    error.status = 400;
    throw error;
  }
  if (!(await rateLimit(`fm:rl:redeem:addr:${checked.address}`, 2, 86400))) {
    const error = new Error("That address already redeemed today.");
    error.status = 429;
    throw error;
  }
  if (!(await rateLimit(`fm:rl:redeem:sess:${session.id}`, 2, 86400))) {
    const error = new Error("This Aer ledger already asked the faucet today.");
    error.status = 429;
    throw error;
  }
  await debitRedeem(session, cost, "Redeem queued");
  session.lastRedeemAt = Date.now();
  session.redeemAddress = checked.address;
  await saveSession(session);
  const record = {
    id: `p${randomBytes(8).toString("hex")}`,
    sessionId: session.id,
    address: checked.address,
    aer: cost,
    fm: FM_PER_REDEEM,
    status: "pending",
    createdAt: Date.now(),
    ip,
    txHash: "",
    explorer: "",
    note: "Queued.",
  };
  await savePayout(record);
  await redis(["LPUSH", `fm:pay:sess:${session.id}`, record.id]);
  await redis(["LTRIM", `fm:pay:sess:${session.id}`, "0", "19"]);
  if (idem) await redis(["SET", `fm:pay:idem:${session.id}:${idem}`, record.id, "EX", String(60 * 60 * 24 * 7)]);
  return settle(record);
}

export async function listSessionPayouts(sessionId) {
  if (!sessionId) return [];
  const ids = (await redis(["LRANGE", `fm:pay:sess:${sessionId}`, "0", "19"])) || [];
  const rows = [];
  for (const id of ids) {
    const row = await readPayout(id);
    if (row) rows.push(publicPayout(row));
  }
  return rows;
}

export async function reviewPayout(id, action) {
  const record = await readPayout(id);
  if (!record) {
    const error = new Error("No payout with that id.");
    error.status = 404;
    throw error;
  }
  if (action === "reject") {
    if (record.status === "paid") {
      const error = new Error("That payout already landed.");
      error.status = 409;
      throw error;
    }
    if (record.status !== "rejected") {
      record.status = "rejected";
      record.note = "Rejected by admin.";
      await savePayout(record);
      await refundRedeem(record.sessionId, record.aer, "Redeem rejected");
    }
    return record;
  }
  if (action === "approve") {
    record.status = "approved";
    await savePayout(record);
    return settle(record);
  }
  const error = new Error("Use approve or reject.");
  error.status = 400;
  throw error;
}
