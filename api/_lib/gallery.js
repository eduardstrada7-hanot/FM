import { creditGalleryPost } from "./aer.js";
import { cleanNickname, cleanText, clientIp, hasProfanity, readJson, send } from "./guard.js";
import { rateLimit, redis, redisConfigured } from "./redis.js";

const SETTINGS_KEYS = [
  "name", "face", "graffitiName", "graffitiOn", "denom", "ink", "primary", "secondary", "accent",
  "paper", "border", "guilloche", "guillocheSeed", "serial", "seal", "faceMode", "faceFilter",
  "mascot", "stamps", "graffitiStyle", "graffitiSeed", "effects", "watermark", "signature",
];

function cleanSettings(raw) {
  if (!raw || typeof raw !== "object") return null;
  const settings = {};
  for (const key of SETTINGS_KEYS) {
    if (key in raw) settings[key] = raw[key];
  }
  settings.name = cleanText(settings.name, 28) || "WE THE PEOPLE";
  settings.face = cleanText(settings.face, 42) || "IN FUN WE TRUST";
  settings.graffitiName = cleanText(settings.graffitiName, 22);
  settings.watermark = cleanText(settings.watermark, 18) || "FUNYMUNY";
  settings.serial = cleanText(settings.serial, 16) || "FM000000";
  if (settings.faceMode === "photo") settings.faceMode = "logo";
  if (hasProfanity(`${settings.name} ${settings.face} ${settings.graffitiName} ${settings.watermark}`)) return null;
  if (!Array.isArray(settings.stamps)) settings.stamps = [];
  settings.stamps = settings.stamps.slice(0, 12).map((stamp) => ({
    label: cleanText(stamp?.label, 18),
    x: Number(stamp?.x) || 500,
    y: Number(stamp?.y) || 240,
    rot: Number(stamp?.rot) || 0,
  }));
  if (!Array.isArray(settings.signature)) settings.signature = [];
  settings.signature = settings.signature.slice(0, 24).map((stroke) =>
    Array.isArray(stroke) ? stroke.slice(0, 80).map((point) => ({
      x: Number(point?.x) || 0,
      y: Number(point?.y) || 0,
    })) : [],
  );
  const packed = JSON.stringify(settings);
  if (packed.length > 7000) return null;
  return settings;
}

function cleanThumb(thumb) {
  const value = String(thumb || "");
  if (!/^data:image\/(jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(value)) return null;
  if (value.length > 48000) return null;
  return value;
}

async function readGallery() {
  const ids = (await redis(["LRANGE", "fm:gallery", "0", "23"])) || [];
  const bills = [];
  for (const id of ids) {
    const raw = await redis(["GET", `fm:bill:${id}`]);
    if (!raw) continue;
    try {
      const bill = JSON.parse(raw);
      if ((bill.reports || 0) >= 3) continue;
      bills.push({
        id: bill.id,
        nickname: bill.nickname,
        likes: bill.likes || 0,
        thumb: bill.thumb,
        settings: bill.settings,
        at: bill.at,
      });
    } catch {
      // Skip a damaged row and keep the wall standing.
    }
  }
  return bills;
}

export async function handleGallery(req, res) {
  if (req.method === "OPTIONS") {
    res.statusCode = 204;
    res.end();
    return;
  }
  if (!redisConfigured()) {
    send(res, 200, { configured: false, bills: [] });
    return;
  }
  try {
    const url = new URL(req.url || "/", "http://localhost");
    if (req.method === "GET") {
      send(res, 200, { configured: true, bills: await readGallery() });
      return;
    }
    if (req.method !== "POST") {
      send(res, 405, { error: "Use GET or POST." });
      return;
    }
    const body = await readJson(req);
    const ip = clientIp(req);
    const action = body.action || (url.pathname.endsWith("/like") ? "like" : url.pathname.endsWith("/report") ? "report" : "post");

    if (action === "like" || action === "report") {
      const id = cleanText(body.id, 40);
      const clientId = cleanText(body.clientId, 64);
      if (!id || !clientId) {
        send(res, 400, { error: "Missing bill." });
        return;
      }
      const allowed = await rateLimit(`fm:rl:${action}:${ip}`, 30, 3600);
      if (!allowed) {
        send(res, 429, { error: "Easy on the stamp pad. Try again later." });
        return;
      }
      const raw = await redis(["GET", `fm:bill:${id}`]);
      if (!raw) {
        send(res, 404, { error: "That bill already left the wall." });
        return;
      }
      const bill = JSON.parse(raw);
      const seenKey = `fm:${action}:${id}`;
      const added = Number(await redis(["SADD", seenKey, clientId]));
      await redis(["EXPIRE", seenKey, String(60 * 60 * 24 * 30)]);
      if (added) {
        if (action === "like") bill.likes = (bill.likes || 0) + 1;
        else bill.reports = (bill.reports || 0) + 1;
        await redis(["SET", `fm:bill:${id}`, JSON.stringify(bill)]);
      }
      send(res, 200, { configured: true, likes: bill.likes || 0, hidden: (bill.reports || 0) >= 3 });
      return;
    }

    const nickname = cleanNickname(body.nickname);
    const settings = cleanSettings(body.settings);
    const thumb = cleanThumb(body.thumb);
    if (!nickname || !settings || !thumb) {
      send(res, 400, { error: "That bill could not go on the wall. Check the nickname and the design." });
      return;
    }
    const slow = await rateLimit(`fm:rl:post:slow:${ip}`, 1, 40);
    const hourly = await rateLimit(`fm:rl:post:hour:${ip}`, 4, 3600);
    if (!slow || !hourly) {
      send(res, 429, { error: "The wall is full of your recent bills. Come back later." });
      return;
    }
    const id = `b${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
    const bill = { id, nickname, settings, thumb, likes: 0, reports: 0, at: Date.now() };
    await redis(["SET", `fm:bill:${id}`, JSON.stringify(bill)]);
    await redis(["EXPIRE", `fm:bill:${id}`, String(60 * 60 * 24 * 45)]);
    await redis(["LPUSH", "fm:gallery", id]);
    await redis(["LTRIM", "fm:gallery", "0", "39"]);
    const aer = await creditGalleryPost(body.sessionId, ip);
    send(res, 200, { configured: true, aer, bill: { id, nickname, likes: 0, thumb, settings, at: bill.at } });
  } catch (error) {
    const tooLarge = error?.message === "too-large";
    send(res, tooLarge ? 413 : 503, { error: tooLarge ? "That bill file is too big for the wall." : "The gallery printer jammed." });
  }
}
