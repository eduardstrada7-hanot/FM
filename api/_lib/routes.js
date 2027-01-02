import {
  aerReady,
  claimPrint,
  claimSpin,
  createSession,
  finishQuiz,
  finishRound,
  sessionState,
  startQuiz,
  startRound,
} from "./aer.js";
import { faucetStatus, listPayouts, publicPayout, readPayout, redeem, reviewPayout } from "./faucet.js";
import { clientIp, readJson, send } from "./guard.js";
import { redisConfigured } from "./redis.js";
import { weekKey } from "./guard.js";

function env(name) {
  return (process.env[name] || "").trim();
}

function fail(res, error) {
  send(res, error.status || 500, { error: error.message || "The printer jammed." });
}

export async function handleStatus(req, res) {
  send(res, 200, {
    configured: redisConfigured(),
    week: weekKey(),
    aer: aerReady(),
    faucet: faucetStatus(),
  });
}

export async function handleAer(req, res) {
  if (req.method === "OPTIONS") {
    res.statusCode = 204;
    res.end();
    return;
  }
  if (!aerReady()) {
    send(res, 200, { configured: false, balance: 0, history: [] });
    return;
  }
  try {
    const url = new URL(req.url || "/", "http://localhost");
    if (req.method === "GET") {
      send(res, 200, await sessionState(url.searchParams.get("sessionId")));
      return;
    }
    if (req.method !== "POST") {
      send(res, 405, { error: "Use GET or POST." });
      return;
    }
    const body = await readJson(req);
    const action = body.action || "session";
    if (action === "session") send(res, 200, await createSession(req));
    else if (action === "round-start") send(res, 200, await startRound(req, body));
    else if (action === "round-finish") send(res, 200, await finishRound(req, body));
    else if (action === "quiz-start") send(res, 200, await startQuiz(req, body));
    else if (action === "quiz-finish") send(res, 200, await finishQuiz(req, body));
    else if (action === "spin") send(res, 200, await claimSpin(req, body));
    else if (action === "print") send(res, 200, await claimPrint(req, body));
    else send(res, 400, { error: "Unknown Aer action." });
  } catch (error) {
    fail(res, error);
  }
}

export async function handleFaucet(req, res) {
  if (req.method === "OPTIONS") {
    res.statusCode = 204;
    res.end();
    return;
  }
  try {
    const url = new URL(req.url || "/", "http://localhost");
    if (req.method === "GET") {
      const id = url.searchParams.get("id");
      if (id) {
        const row = await readPayout(id);
        if (!row) {
          send(res, 404, { error: "No payout with that id." });
          return;
        }
        send(res, 200, { configured: redisConfigured(), payout: publicPayout(row), faucet: faucetStatus() });
        return;
      }
      send(res, 200, { configured: redisConfigured(), faucet: faucetStatus() });
      return;
    }
    if (req.method !== "POST") {
      send(res, 405, { error: "Use GET or POST." });
      return;
    }
    if (!redisConfigured()) {
      const faucet = faucetStatus();
      send(res, 200, {
        configured: false,
        faucet,
        payout: { status: "pending", note: faucet.dateOpen ? "The faucet opens soon." : faucet.openLabel },
      });
      return;
    }
    const body = await readJson(req);
    const payout = await redeem(req, body);
    send(res, 200, { configured: true, payout: publicPayout(payout), faucet: faucetStatus() });
  } catch (error) {
    fail(res, error);
  }
}

function adminOk(req) {
  const token = env("ADMIN_TOKEN");
  if (!token) return false;
  const header = String(req.headers.authorization || "");
  return header === `Bearer ${token}`;
}

export async function handleAdmin(req, res) {
  if (!adminOk(req)) {
    send(res, 401, { error: "Admin token required." });
    return;
  }
  if (!redisConfigured()) {
    send(res, 503, { error: "Redis is not configured." });
    return;
  }
  try {
    if (req.method === "GET") {
      send(res, 200, { faucet: faucetStatus(), payouts: await listPayouts(), ip: clientIp(req) });
      return;
    }
    const body = await readJson(req);
    send(res, 200, { payout: await reviewPayout(body.id, body.action) });
  } catch (error) {
    fail(res, error);
  }
}
