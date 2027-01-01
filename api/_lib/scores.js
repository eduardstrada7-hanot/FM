import { cleanNickname, clientIp, readJson, scoreLooksReal, send, weekKey } from "./guard.js";
import { rateLimit, redis, redisConfigured } from "./redis.js";

function boardKey() {
  return `fm:lb:${weekKey()}`;
}

async function readBoard() {
  const rows = (await redis(["LRANGE", boardKey(), "0", "40"])) || [];
  return rows
    .map((row) => {
      try { return JSON.parse(row); } catch { return null; }
    })
    .filter(Boolean)
    .sort((a, b) => b.score - a.score || a.at - b.at)
    .slice(0, 10);
}

export async function handleScores(req, res) {
  if (req.method === "OPTIONS") {
    res.statusCode = 204;
    res.end();
    return;
  }
  if (!redisConfigured()) {
    send(res, 200, { configured: false, week: weekKey(), scores: [] });
    return;
  }
  try {
    if (req.method === "GET") {
      send(res, 200, { configured: true, week: weekKey(), scores: await readBoard() });
      return;
    }
    if (req.method !== "POST") {
      send(res, 405, { error: "Use GET or POST." });
      return;
    }
    const body = await readJson(req);
    const nickname = cleanNickname(body.nickname);
    if (!nickname) {
      send(res, 400, { error: "Pick a short nickname with letters or numbers." });
      return;
    }
    if (!scoreLooksReal(body)) {
      send(res, 400, { error: "That score does not match a real 45-second round." });
      return;
    }
    const ip = clientIp(req);
    const slow = await rateLimit(`fm:rl:score:slow:${ip}`, 1, 25);
    const hourly = await rateLimit(`fm:rl:score:hour:${ip}`, 8, 3600);
    if (!slow || !hourly) {
      send(res, 429, { error: "The printer needs a short break. Try again later." });
      return;
    }
    const entry = {
      nickname,
      score: Math.floor(Number(body.score)),
      caught: Math.floor(Number(body.caught)),
      at: Date.now(),
    };
    await redis(["LPUSH", boardKey(), JSON.stringify(entry)]);
    await redis(["LTRIM", boardKey(), "0", "79"]);
    await redis(["EXPIRE", boardKey(), String(60 * 60 * 24 * 16)]);
    send(res, 200, { configured: true, week: weekKey(), scores: await readBoard() });
  } catch {
    send(res, 503, { configured: true, error: "The score printer jammed. Try again in a bit." });
  }
}
