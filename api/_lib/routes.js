import {
  aerReady,
  claimPrint,
  claimSpin,
  creditHeroClicks,
  creditSiteClicks,
  finishQuiz,
  finishRound,
  finishStackRound,
  mergeSession,
  playFlipRound,
  sessionState,
  startFlipRound,
  startQuiz,
  answerQuiz,
  startRound,
  startStackRound,
} from "./aer.js";
import { handleAuth } from "./auth.js";
import { faucetStatus, listPayouts, listSessionPayouts, publicPayout, readPayout, redeem, reviewPayout } from "./faucet.js";
import { playerSession } from "./aer.js";
import { closeDueWeeks, closeWeek, contestKilled, contestWindow, listAudit, overrideWinners, publicContest, setContestKill } from "./contest.js";
import { listReports, reviewReport } from "./gallery.js";
import { clientIp, readJson, send } from "./guard.js";
import { redisConfigured } from "./redis.js";
import { weekKey } from "./guard.js";
import { publicSpinOdds } from "./spin-odds.js";

function env(name) {
  return (process.env[name] || "").trim();
}

function fail(res, error) {
  send(res, error.status || 500, { error: error.message || "The printer jammed." });
}

export async function handleStatus(req, res) {
  if (redisConfigured()) {
    try {
      await closeDueWeeks({ source: "status" });
    } catch {
      // A busy contest lock should not hide site status.
    }
  }
  send(res, 200, {
    configured: redisConfigured(),
    week: weekKey(),
    aer: aerReady(),
    faucet: faucetStatus(),
    spinOdds: publicSpinOdds(),
  });
}

export async function handleAuthRoute(req, res) {
  await handleAuth(req, res, mergeSession);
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
    if (req.method === "GET") {
      send(res, 200, await sessionState(req, res));
      return;
    }
    if (req.method !== "POST") {
      send(res, 405, { error: "Use GET or POST." });
      return;
    }
    const body = await readJson(req);
    const action = body.action || "session";
    if (action === "session") send(res, 200, await sessionState(req, res));
    else if (action === "round-start") send(res, 200, await startRound(req, res));
    else if (action === "round-finish") send(res, 200, await finishRound(req, res, body));
    else if (action === "quiz-start") send(res, 200, await startQuiz(req, res, body));
    else if (action === "quiz-answer") send(res, 200, await answerQuiz(req, res, body));
    else if (action === "quiz-finish") send(res, 200, await finishQuiz(req, res, body));
    else if (action === "spin") send(res, 200, await claimSpin(req, res));
    else if (action === "print") send(res, 200, await claimPrint(req, res));
    else if (action === "hero-click") send(res, 200, await creditHeroClicks(req, res, body));
    else if (action === "site-click") send(res, 200, await creditSiteClicks(req, res, body));
    else if (action === "flip-start") send(res, 200, await startFlipRound(req, res));
    else if (action === "flip") send(res, 200, await playFlipRound(req, res, body));
    else if (action === "stack-start") send(res, 200, await startStackRound(req, res));
    else if (action === "stack-finish") send(res, 200, await finishStackRound(req, res, body));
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
      if (url.searchParams.get("mine") === "1" && aerReady()) {
        const { session } = await playerSession(req, res);
        send(res, 200, {
          configured: redisConfigured(),
          faucet: faucetStatus(),
          payouts: await listSessionPayouts(session.id),
        });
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
    const payout = await redeem(req, res, body);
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
      send(res, 200, {
        faucet: faucetStatus(),
        payouts: await listPayouts(),
        reports: await listReports(),
        contest: await publicContest(),
        contestKilled: await contestKilled(),
        contestAudit: await listAudit(),
        ip: clientIp(req),
      });
      return;
    }
    const body = await readJson(req);
    if (body.kind === "report") {
      send(res, 200, { report: await reviewReport(body.id, body.action) });
      return;
    }
    if (body.kind === "contest") {
      if (body.action === "kill") send(res, 200, await setContestKill(true));
      else if (body.action === "unkill") send(res, 200, await setContestKill(false));
      else if (body.action === "close") send(res, 200, await closeWeek(body.weekId || contestWindow(new Date(contestWindow().startsAt - 1000)).weekId, { source: "admin", force: true }));
      else if (body.action === "close-due") send(res, 200, await closeDueWeeks({ source: "admin" }));
      else if (body.action === "override") send(res, 200, { result: await overrideWinners(body.weekId, body.billIds || []) });
      else send(res, 400, { error: "Unknown contest action." });
      return;
    }
    send(res, 200, { payout: await reviewPayout(body.id, body.action) });
  } catch (error) {
    fail(res, error);
  }
}
