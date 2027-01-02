import { creditGalleryPost, playerSession } from "./aer.js";
import { ensurePlayer, loadProfile, saveProfile } from "./auth.js";
import { cleanNickname, cleanText, clientIp, hasProfanity, readJson, send } from "./guard.js";
import { rateLimit, readJson as readStore, redis, redisConfigured, writeJson } from "./redis.js";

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

async function readGallery(hidden) {
  const ids = (await redis(["LRANGE", "fm:gallery", "0", "23"])) || [];
  const skip = new Set(hidden || []);
  const bills = [];
  for (const id of ids) {
    if (skip.has(id)) continue;
    const raw = await redis(["GET", `fm:bill:${id}`]);
    if (!raw) continue;
    try {
      const bill = JSON.parse(raw);
      if (bill.removed) continue;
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

export async function listReports() {
  const ids = (await redis(["LRANGE", "fm:reports", "0", "49"])) || [];
  const rows = [];
  for (const id of ids) {
    const row = await readStore(`fm:report:${id}`);
    if (row) rows.push(row);
  }
  return rows;
}

export async function reviewReport(id, action) {
  const report = await readStore(`fm:report:${id}`);
  if (!report) {
    const error = new Error("No report with that id.");
    error.status = 404;
    throw error;
  }
  if (action === "remove") {
    const raw = await redis(["GET", `fm:bill:${report.billId}`]);
    if (raw) {
      const bill = JSON.parse(raw);
      bill.removed = true;
      await redis(["SET", `fm:bill:${report.billId}`, JSON.stringify(bill)]);
    }
    report.status = "removed";
  } else {
    report.status = "dismissed";
  }
  await writeJson(`fm:report:${id}`, report, 60 * 60 * 24 * 90);
  return report;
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
      let hidden = [];
      try {
        const player = await ensurePlayer(req, res);
        if (player) hidden = (await loadProfile(player.id)).hidden || [];
      } catch {
        hidden = [];
      }
      send(res, 200, { configured: true, bills: await readGallery(hidden), hiddenCount: hidden.length });
      return;
    }
    if (req.method !== "POST") {
      send(res, 405, { error: "Use GET or POST." });
      return;
    }
    const body = await readJson(req);
    const ip = clientIp(req);
    const action = body.action || (url.pathname.endsWith("/like") ? "like" : url.pathname.endsWith("/report") ? "report" : "post");

    if (action === "hide" || action === "unhide-all") {
      const player = await ensurePlayer(req, res);
      if (!player) {
        send(res, 503, { error: "The wall needs the ledger keys before hides can be saved." });
        return;
      }
      const profile = await loadProfile(player.id);
      if (action === "unhide-all") {
        profile.hidden = [];
      } else {
        const id = cleanText(body.id, 40);
        if (!id) {
          send(res, 400, { error: "Missing bill." });
          return;
        }
        profile.hidden = [...new Set([...(profile.hidden || []), id])].slice(0, 200);
      }
      await saveProfile(player.id, profile);
      send(res, 200, { configured: true, bills: await readGallery(profile.hidden), hiddenCount: profile.hidden.length });
      return;
    }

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
        else {
          bill.reports = (bill.reports || 0) + 1;
          const reportId = `r${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
          await writeJson(`fm:report:${reportId}`, {
            id: reportId,
            billId: id,
            nickname: bill.nickname,
            status: "open",
            at: Date.now(),
          }, 60 * 60 * 24 * 90);
          await redis(["LPUSH", "fm:reports", reportId]);
          await redis(["LTRIM", "fm:reports", "0", "99"]);
        }
        await redis(["SET", `fm:bill:${id}`, JSON.stringify(bill)]);
      }
      send(res, 200, {
        configured: true,
        likes: bill.likes || 0,
        reported: action === "report",
        note: action === "report" ? "Report sent for review. The bill stays on the wall." : "",
      });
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
    let playerId = "";
    try {
      const { player } = await playerSession(req, res);
      playerId = player.id;
    } catch {
      playerId = "";
    }
    const aer = await creditGalleryPost(playerId, ip);
    send(res, 200, { configured: true, aer, bill: { id, nickname, likes: 0, thumb, settings, at: bill.at } });
  } catch (error) {
    const tooLarge = error?.message === "too-large";
    send(res, tooLarge ? 413 : 503, { error: tooLarge ? "That bill file is too big for the wall." : "The gallery printer jammed." });
  }
}
