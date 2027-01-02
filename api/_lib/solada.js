import { readJson, redis, redisConfigured, writeJson } from "./redis.js";

const SOURCE = "https://www.solada.fun/coin/fm-2";
const CACHE_KEY = "fm:solada:stats";
const CACHE_MS = 5 * 60 * 1000;
const GOAL_NIGHT = 36000;

let memoryCache = null;

function unavailable(reason) {
  return {
    available: false,
    source: SOURCE,
    sourceLabel: "Solada",
    message: "live stats unavailable",
    reason,
    cachedAt: Date.now(),
  };
}

function pick(html, pattern) {
  const match = html.match(pattern);
  if (!match) return null;
  const value = Number(match[1]);
  return Number.isFinite(value) ? value : null;
}

export function parseSoladaHtml(html) {
  const text = String(html || "");
  const holderMatch = text.match(/trades24h\\":\d+,\\"lastTradeAtMs\\":\d+,\\"holders\\":(\d+)/);
  const holders = holderMatch ? Number(holderMatch[1]) : pick(text, /id="m-holders">(\d+)/);
  const trades24h = pick(text, /\\"trades24h\\":(\d+)/) ?? pick(text, /id="m-trades">(\d+)/);
  const marketCapNight = pick(text, /\\"marketCapAda\\":([0-9.]+)/);
  const raisedNight = pick(text, /\\"curveAda\\":([0-9.]+)/);
  const goalNight = pick(text, /\\"needAda\\":([0-9.]+)/) ?? GOAL_NIGHT;
  const progressBps = pick(text, /\\"progressBps\\":(\d+)/);
  if (![holders, trades24h, marketCapNight, raisedNight].every((value) => value != null)) {
    return null;
  }
  const goal = goalNight > 0 ? goalNight : GOAL_NIGHT;
  const progressPct = progressBps != null ? progressBps / 100 : (raisedNight / goal) * 100;
  return {
    available: true,
    source: SOURCE,
    sourceLabel: "Solada",
    holders: Math.round(holders),
    trades24h: Math.round(trades24h),
    marketCapNight: Math.round(marketCapNight),
    raisedNight: Math.round(raisedNight),
    goalNight: Math.round(goal),
    progressPct: Math.max(0, Math.min(100, Number(progressPct.toFixed(1)))),
    cachedAt: Date.now(),
  };
}

async function readCache() {
  if (memoryCache && Date.now() - memoryCache.cachedAt < CACHE_MS) return memoryCache;
  if (!redisConfigured()) return null;
  try {
    const cached = await readJson(CACHE_KEY);
    if (cached?.cachedAt && Date.now() - cached.cachedAt < CACHE_MS) {
      memoryCache = cached;
      return cached;
    }
  } catch {
    return null;
  }
  return null;
}

async function writeCache(stats) {
  memoryCache = stats;
  if (!redisConfigured()) return;
  try {
    await writeJson(CACHE_KEY, stats, 300);
  } catch {
    // The in-memory cache still covers this instance.
  }
}

export async function loadSoladaStats() {
  const cached = await readCache();
  if (cached) return { ...cached, cached: true };
  try {
    const response = await fetch(SOURCE, {
      headers: {
        Accept: "text/html",
        "User-Agent": "FunyMunySite/1.0 (+https://fm-khaki-five.vercel.app)",
      },
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return unavailable(`solada ${response.status}`);
    const html = await response.text();
    const parsed = parseSoladaHtml(html);
    if (!parsed) return unavailable("parse");
    await writeCache(parsed);
    return { ...parsed, cached: false };
  } catch (error) {
    return unavailable(error?.name || "fetch");
  }
}
