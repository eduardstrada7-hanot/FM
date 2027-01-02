import { creditGalleryPost, playerSession } from "./aer.js";
import { ensurePlayer, loadProfile, saveProfile } from "./auth.js";
import { billDaysLeft, billExpired, castVote, contestWindow, myVote, publicContest, rememberEntry, saveBillRecord } from "./contest.js";
import { cleanNickname, cleanText, clientIp, hasProfanity, readJson, send } from "./guard.js";
import { memoryStoreEnabled, rateLimit, readJson as readStore, redis, redisConfigured, writeJson } from "./redis.js";

const SETTINGS_KEYS = [
  "name", "face", "graffitiName", "graffitiOn", "denom", "ink", "primary", "secondary", "accent",
  "paper", "border", "guilloche", "guillocheSeed", "serial", "seal", "faceMode", "faceFilter",
  "nameFont", "faceFont", "nameArc", "faceArc", "textFinish", "layerOrder",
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
  const fonts = new Set(["fraunces", "cinzel", "rye", "spray", "pixel", "bangers", "gothic", "retro", "mono", "grotesk"]);
  settings.nameFont = fonts.has(settings.nameFont) ? settings.nameFont : "fraunces";
  settings.faceFont = fonts.has(settings.faceFont) ? settings.faceFont : "mono";
  settings.nameArc = Boolean(settings.nameArc);
  settings.faceArc = Boolean(settings.faceArc);
  settings.textFinish = ["flat", "emboss", "foil"].includes(settings.textFinish) ? settings.textFinish : "flat";
  const layers = ["graffiti", "signature", "stamps", "watermark"];
  settings.layerOrder = Array.isArray(settings.layerOrder)
    ? [...new Set(settings.layerOrder.filter((layer) => layers.includes(layer)))]
    : layers;
  for (const layer of layers) if (!settings.layerOrder.includes(layer)) settings.layerOrder.push(layer);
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

const WALL_SCAN = 4000;
const PAGE_SIZE = 12;

function cleanBillId(value) {
  const id = String(value || "").trim();
  return /^[A-Za-z0-9_-]{1,40}$/.test(id) ? id : "";
}

async function publicBill(bill, playerId = "") {
  const up = bill.up || 0;
  const down = bill.down || 0;
  return {
    id: bill.id,
    nickname: bill.nickname,
    likes: up - down,
    up,
    down,
    net: up - down,
    mine: await myVote(bill.id, playerId),
    own: Boolean(playerId && bill.ownerId === playerId),
    underReview: Boolean(bill.underReview),
    thumb: bill.thumb,
    settings: bill.settings,
    at: bill.at,
    weekId: bill.weekId || "",
    daysLeft: billDaysLeft(bill),
    href: `/bill/${bill.id}`,
  };
}

function parseBill(raw) {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

async function loadBillMap(ids) {
  const map = new Map();
  for (let i = 0; i < ids.length; i += 40) {
    const chunk = ids.slice(i, i + 40);
    const rows = (await redis(["MGET", ...chunk.map((id) => `fm:bill:${id}`)])) || [];
    chunk.forEach((id, index) => {
      map.set(id, parseBill(rows[index]));
    });
  }
  return map;
}

function inThisWeek(bill, window) {
  if (bill.weekId && bill.weekId === window.weekId) return true;
  const at = Number(bill.at) || 0;
  return at >= window.startsAt && at < window.closesAt;
}

async function dropStaleIds(ids) {
  for (const id of ids.slice(0, 24)) {
    await redis(["LREM", "fm:gallery", "0", id]);
  }
}

async function readGalleryPage({ hidden, playerId = "", cursor = "", sort = "new", scope = "all", limit = PAGE_SIZE } = {}) {
  const skip = new Set(hidden || []);
  const window = contestWindow();
  const ids = [...new Set((await redis(["LRANGE", "fm:gallery", "0", String(WALL_SCAN - 1)])) || [])];
  const pageSize = Math.max(1, Math.min(PAGE_MAX(), Math.floor(Number(limit) || PAGE_SIZE)));
  const stale = [];

  if (sort === "top") {
    const live = [];
    const records = await loadBillMap(ids);
    for (const id of ids) {
      const bill = records.get(id);
      if (!bill || bill.removed || billExpired(bill)) {
        if (!bill || billExpired(bill)) stale.push(id);
        continue;
      }
      if (skip.has(id)) continue;
      if (scope === "week" && !inThisWeek(bill, window)) continue;
      live.push(bill);
    }
    live.sort((a, b) => {
      const netA = (a.up || 0) - (a.down || 0);
      const netB = (b.up || 0) - (b.down || 0);
      if (netB !== netA) return netB - netA;
      return (b.at || 0) - (a.at || 0);
    });
    const offset = Math.max(0, Math.floor(Number(cursor) || 0));
    const slice = live.slice(offset, offset + pageSize);
    const bills = [];
    for (const bill of slice) bills.push(await publicBill(bill, playerId));
    await dropStaleIds(stale);
    const next = offset + slice.length;
    return {
      bills,
      nextCursor: next < live.length ? String(next) : "",
      hasMore: next < live.length,
      total: live.length,
    };
  }

  let start = 0;
  if (cursor) {
    const index = ids.indexOf(cursor);
    start = index >= 0 ? index + 1 : 0;
  }
  const bills = [];
  let examined = cursor;
  let index = start;
  while (index < ids.length && bills.length < pageSize) {
    const chunkIds = ids.slice(index, index + 40);
    const records = await loadBillMap(chunkIds);
    for (const id of chunkIds) {
      examined = id;
      index += 1;
      const bill = records.get(id);
      if (!bill || bill.removed || billExpired(bill)) {
        if (!bill || billExpired(bill)) stale.push(id);
        continue;
      }
      if (skip.has(id)) continue;
      if (scope === "week" && !inThisWeek(bill, window)) continue;
      bills.push(await publicBill(bill, playerId));
      if (bills.length >= pageSize) break;
    }
  }
  await dropStaleIds(stale);
  const examinedAt = examined ? ids.indexOf(examined) : -1;
  const hasMore = examinedAt >= 0 && examinedAt < ids.length - 1;
  return {
    bills,
    nextCursor: hasMore ? examined : "",
    hasMore,
    total: null,
  };
}

function PAGE_MAX() {
  return 24;
}

async function readOneBill(id, playerId = "") {
  const billId = cleanBillId(id);
  if (!billId) return { expired: true, id: "" };
  const raw = await redis(["GET", `fm:bill:${billId}`]);
  const bill = parseBill(raw);
  if (!bill || bill.removed || billExpired(bill)) {
    return { expired: true, id: billId, lifeDays: 45 };
  }
  return { expired: false, id: billId, lifeDays: 45, bill: await publicBill(bill, playerId) };
}

async function readGallery(hidden, playerId = "") {
  const page = await readGalleryPage({ hidden, playerId, limit: 24, sort: "new", scope: "all" });
  return page.bills;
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
      await saveBillRecord(bill);
    }
    report.status = "removed";
  } else {
    report.status = "dismissed";
    const raw = await redis(["GET", `fm:bill:${report.billId}`]);
    if (raw) {
      const bill = JSON.parse(raw);
      const open = (await listReports()).some((row) => row.billId === bill.id && row.status === "open" && row.id !== report.id);
      bill.underReview = open;
      await saveBillRecord(bill);
    }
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
    send(res, 200, {
      configured: false,
      bills: [],
      notice: "The public wall needs the database keys. Until then, bills stay in this browser only.",
      lifeDays: 45,
    });
    return;
  }
  try {
    const url = new URL(req.url || "/", "http://localhost");
    if (req.method === "GET") {
      let hidden = [];
      let accountId = "";
      try {
        const player = await ensurePlayer(req, res);
        if (player) {
          if (player.kind === "account") accountId = player.id;
          hidden = (await loadProfile(player.id)).hidden || [];
        }
      } catch {
        hidden = [];
      }
      const billId = cleanBillId(url.searchParams.get("id"));
      if (billId) {
        send(res, 200, { configured: true, ...(await readOneBill(billId, accountId)) });
        return;
      }
      const sort = url.searchParams.get("sort") === "top" ? "top" : "new";
      const scope = url.searchParams.get("scope") === "week" ? "week" : "all";
      const page = await readGalleryPage({
        hidden,
        playerId: accountId,
        cursor: url.searchParams.get("cursor") || "",
        sort,
        scope,
        limit: url.searchParams.get("limit") || PAGE_SIZE,
      });
      send(res, 200, {
        configured: true,
        bills: page.bills,
        nextCursor: page.nextCursor,
        hasMore: page.hasMore,
        total: page.total,
        sort,
        scope,
        lifeDays: 45,
        hiddenCount: hidden.length,
        contest: await publicContest(accountId),
      });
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
      send(res, 200, { configured: true, bills: await readGallery(profile.hidden, player.kind === "account" ? player.id : ""), hiddenCount: profile.hidden.length, contest: await publicContest(player.id) });
      return;
    }

    if (action === "vote") {
      const result = await castVote(req, res, body);
      send(res, 200, { configured: true, ...result });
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
      if (billExpired(bill)) {
        send(res, 404, { error: "That bill already left the wall." });
        return;
      }
      const seenKey = `fm:${action}:${id}`;
      const added = Number(await redis(["SADD", seenKey, clientId]));
      await redis(["EXPIRE", seenKey, String(60 * 60 * 24 * 30)]);
      if (added) {
        if (action === "like") bill.likes = (bill.likes || 0) + 1;
        else {
          bill.reports = (bill.reports || 0) + 1;
          bill.underReview = true;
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
        await saveBillRecord(bill);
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
    const localWall = memoryStoreEnabled();
    const slow = await rateLimit(`fm:rl:post:slow:${ip}`, localWall ? 30 : 1, localWall ? 60 : 40);
    const hourly = await rateLimit(`fm:rl:post:hour:${ip}`, localWall ? 60 : 4, 3600);
    if (!slow || !hourly) {
      send(res, 429, { error: "The wall is full of your recent bills. Come back later." });
      return;
    }
    const id = `b${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
    let playerId = "";
    let ownerKind = "guest";
    try {
      const { player } = await playerSession(req, res);
      playerId = player.id;
      ownerKind = player.kind;
    } catch {
      try {
        const player = await ensurePlayer(req, res);
        if (player) {
          playerId = player.id;
          ownerKind = player.kind;
        }
      } catch {
        playerId = "";
      }
    }
    const week = contestWindow();
    const bill = {
      id,
      nickname,
      settings,
      thumb,
      likes: 0,
      up: 0,
      down: 0,
      reports: 0,
      underReview: false,
      ownerId: playerId,
      ownerKind,
      weekId: week.weekId,
      at: Date.now(),
    };
    await saveBillRecord(bill);
    await redis(["LPUSH", "fm:gallery", id]);
    await redis(["LTRIM", "fm:gallery", "0", String(WALL_SCAN - 1)]);
    await redis(["LPUSH", `fm:gallery:week:${week.weekId}`, id]);
    await redis(["EXPIRE", `fm:gallery:week:${week.weekId}`, String(60 * 60 * 24 * 50)]);
    await rememberEntry(bill);
    const aer = await creditGalleryPost(playerId, ip);
    send(res, 200, {
      configured: true,
      aer,
      bill: { id, nickname, likes: 0, up: 0, down: 0, thumb, settings, at: bill.at, daysLeft: 45, href: `/bill/${id}` },
    });
  } catch (error) {
    if (error?.status) {
      send(res, error.status, { error: error.message });
      return;
    }
    const tooLarge = error?.message === "too-large";
    send(res, tooLarge ? 413 : 503, { error: tooLarge ? "That bill file is too big for the wall." : "The gallery printer jammed." });
  }
}
