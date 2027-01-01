const PROFANITY = [
  "fuck", "shit", "bitch", "asshole", "bastard", "dick", "piss", "cunt", "slut", "whore",
  "nigger", "nigga", "faggot", "retard", "rape", "porn", "sex", "nazi", "hitler",
];

export function clientIp(req) {
  const forwarded = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim();
  return forwarded || req.socket?.remoteAddress || "unknown";
}

export function send(res, status, body) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(body));
}

export async function readJson(req) {
  if (req.body && typeof req.body === "object" && !Buffer.isBuffer(req.body)) return req.body;
  if (typeof req.body === "string" && req.body) return JSON.parse(req.body);
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 80_000) throw new Error("too-large");
    chunks.push(chunk);
  }
  if (!chunks.length) return {};
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

export function cleanNickname(value) {
  const nickname = String(value || "").trim().replace(/\s+/g, " ");
  if (!/^[A-Za-z0-9][A-Za-z0-9 _-]{1,15}$/.test(nickname)) return null;
  if (hasProfanity(nickname)) return null;
  return nickname;
}

export function hasProfanity(value) {
  const text = String(value || "").toLowerCase().replace(/[^a-z0-9]+/g, " ");
  return PROFANITY.some((word) => text.split(" ").includes(word) || text.includes(word));
}

export function cleanText(value, max) {
  return String(value || "").replace(/\s+/g, " ").trim().slice(0, max);
}

export function weekKey(date = new Date()) {
  const utc = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const day = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  const week = Math.ceil((((utc - yearStart) / 86400000) + 1) / 7);
  return `${utc.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

export function scoreLooksReal({ score, caught, gold, durationMs }) {
  const points = Number(score);
  const bills = Number(caught);
  const golden = Number(gold);
  const duration = Number(durationMs);
  if (![points, bills, golden, duration].every(Number.isFinite)) return false;
  if (duration < 40000 || duration > 56000) return false;
  if (bills < 0 || bills > 280 || golden < 0 || golden > bills) return false;
  if (points < 0 || points > 24000) return false;
  if (points > bills * 500 + 50) return false;
  return true;
}
