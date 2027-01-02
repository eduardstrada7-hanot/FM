const memory = globalThis.__fmMemoryStore || (globalThis.__fmMemoryStore = new Map());

function redisUrl() {
  return (process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || "").trim();
}

function redisToken() {
  return (process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || "").trim();
}

export function memoryStoreEnabled() {
  return process.env.AER_DEV_MEMORY === "true" && process.env.VERCEL !== "1";
}

export function redisConfigured() {
  return Boolean(redisUrl() && redisToken()) || memoryStoreEnabled();
}

function memGet(key) {
  const row = memory.get(key);
  if (!row) return null;
  if (row.expiresAt && row.expiresAt <= Date.now()) {
    memory.delete(key);
    return null;
  }
  return row;
}

function memoryCommand(command) {
  const [op, ...args] = command;
  const name = String(op || "").toUpperCase();
  if (name === "GET") return memGet(args[0])?.value ?? null;
  if (name === "SET") {
    const [key, value, ...rest] = args;
    let expiresAt = 0;
    for (let i = 0; i < rest.length; i += 1) {
      if (String(rest[i]).toUpperCase() === "EX") expiresAt = Date.now() + Number(rest[i + 1]) * 1000;
      if (String(rest[i]).toUpperCase() === "NX" && memGet(key)) return null;
    }
    memory.set(key, { value: String(value), expiresAt });
    return "OK";
  }
  if (name === "DEL") {
    let count = 0;
    for (const key of args) {
      if (memory.delete(key)) count += 1;
    }
    return count;
  }
  if (name === "INCR" || name === "INCRBY" || name === "DECRBY") {
    const key = args[0];
    const delta = name === "INCR" ? 1 : name === "INCRBY" ? Number(args[1]) : -Number(args[1]);
    const current = Number(memGet(key)?.value || 0) + delta;
    const prev = memGet(key);
    memory.set(key, { value: String(current), expiresAt: prev?.expiresAt || 0 });
    return current;
  }
  if (name === "EXPIRE") {
    const row = memGet(args[0]);
    if (!row) return 0;
    row.expiresAt = Date.now() + Number(args[1]) * 1000;
    memory.set(args[0], row);
    return 1;
  }
  if (name === "LPUSH") {
    const key = args[0];
    const row = memGet(key) || { value: [], expiresAt: 0 };
    const list = Array.isArray(row.value) ? row.value : [];
    for (const item of args.slice(1)) list.unshift(String(item));
    memory.set(key, { value: list, expiresAt: row.expiresAt || 0 });
    return list.length;
  }
  if (name === "LRANGE") {
    const list = memGet(args[0])?.value;
    if (!Array.isArray(list)) return [];
    const start = Number(args[1]);
    const end = Number(args[2]);
    return list.slice(start, end < 0 ? undefined : end + 1);
  }
  if (name === "MGET") {
    return args.map((key) => memGet(key)?.value ?? null);
  }
  if (name === "LREM") {
    const key = args[0];
    const value = String(args[2]);
    const row = memGet(key);
    if (!row || !Array.isArray(row.value)) return 0;
    const before = row.value.length;
    row.value = row.value.filter((item) => item !== value);
    memory.set(key, { value: row.value, expiresAt: row.expiresAt || 0 });
    return before - row.value.length;
  }
  if (name === "LTRIM") {
    const row = memGet(args[0]);
    if (!row || !Array.isArray(row.value)) return "OK";
    const start = Number(args[1]);
    const end = Number(args[2]);
    row.value = row.value.slice(start, end < 0 ? undefined : end + 1);
    memory.set(args[0], row);
    return "OK";
  }
  if (name === "SADD") {
    const key = args[0];
    const row = memGet(key) || { value: new Set(), expiresAt: 0 };
    const set = row.value instanceof Set ? row.value : new Set();
    let added = 0;
    for (const item of args.slice(1)) {
      if (!set.has(String(item))) {
        set.add(String(item));
        added += 1;
      }
    }
    memory.set(key, { value: set, expiresAt: row.expiresAt || 0 });
    return added;
  }
  throw new Error(`memory redis missing ${name}`);
}

export async function redis(command) {
  if (memoryStoreEnabled() && !(redisUrl() && redisToken())) return memoryCommand(command);
  const response = await fetch(redisUrl(), {
    method: "POST",
    headers: {
      Authorization: `Bearer ${redisToken()}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(command),
  });
  if (!response.ok) throw new Error(`redis ${response.status}`);
  const data = await response.json();
  if (data.error) throw new Error(data.error);
  return data.result;
}

export async function rateLimit(key, limit, windowSec) {
  const count = Number(await redis(["INCR", key]));
  if (count === 1) await redis(["EXPIRE", key, String(windowSec)]);
  return count <= limit;
}

export async function readJson(key, fallback = null) {
  const raw = await redis(["GET", key]);
  if (!raw) return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export async function writeJson(key, value, ttlSec) {
  if (ttlSec) await redis(["SET", key, JSON.stringify(value), "EX", String(ttlSec)]);
  else await redis(["SET", key, JSON.stringify(value)]);
}

export async function claimOnce(key, ttlSec) {
  const result = await redis(["SET", key, "1", "NX", "EX", String(ttlSec)]);
  return result === "OK";
}

export async function withLock(key, fn, ttlSec = 20) {
  const locked = await claimOnce(key, ttlSec);
  if (!locked) {
    const error = new Error("The Aer ledger is busy. Try that again in a moment.");
    error.status = 409;
    throw error;
  }
  try {
    return await fn();
  } finally {
    await redis(["DEL", key]);
  }
}
