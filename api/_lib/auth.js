import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { clientIp, readJson, send } from "./guard.js";
import { rateLimit, readJson as readStore, redis, redisConfigured, writeJson } from "./redis.js";

const GUEST_COOKIE = "fm_guest";
const SESSION_COOKIE = "fm_session";
const STATE_COOKIE = "fm_oauth";
const GUEST_TTL = 60 * 60 * 24 * 120;
const SESSION_TTL = 60 * 60 * 24 * 30;

function env(name) {
  return (process.env[name] || "").trim();
}

function devMode() {
  return process.env.AER_DEV_MEMORY === "true" && process.env.VERCEL !== "1";
}

export function authSecret() {
  return env("AUTH_SECRET") || env("AER_SIGNING_SECRET") || (devMode() ? "dev-auth-secret" : "");
}

export function authReady() {
  return redisConfigured() && Boolean(authSecret());
}

function sign(text) {
  return createHmac("sha256", authSecret()).update(text).digest("hex");
}

function safeEqual(a, b) {
  const left = Buffer.from(String(a || ""));
  const right = Buffer.from(String(b || ""));
  return left.length === right.length && timingSafeEqual(left, right);
}

function pack(id) {
  return `${id}.${sign(id)}`;
}

function unpack(value) {
  const raw = String(value || "");
  const cut = raw.lastIndexOf(".");
  if (cut < 1) return "";
  const id = raw.slice(0, cut);
  const mac = raw.slice(cut + 1);
  if (!/^[ga][a-z0-9]{16,48}$/.test(id)) return "";
  if (!safeEqual(mac, sign(id))) return "";
  return id;
}

export function parseCookies(req) {
  const header = String(req.headers.cookie || "");
  const out = {};
  for (const part of header.split(";")) {
    const cut = part.indexOf("=");
    if (cut < 1) continue;
    const key = part.slice(0, cut).trim();
    const value = part.slice(cut + 1).trim();
    try {
      out[key] = decodeURIComponent(value);
    } catch {
      out[key] = value;
    }
  }
  return out;
}

function cookieSecure(req) {
  const proto = String(req.headers["x-forwarded-proto"] || "").split(",")[0].trim();
  return proto === "https" || process.env.VERCEL === "1";
}

export function appendCookie(res, name, value, maxAge, req) {
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${maxAge}`,
  ];
  if (cookieSecure(req)) parts.push("Secure");
  const prev = res.getHeader("Set-Cookie");
  const next = `${parts.join("; ")}`;
  if (!prev) res.setHeader("Set-Cookie", next);
  else res.setHeader("Set-Cookie", [].concat(prev, next));
}

function clearCookie(res, name, req) {
  appendCookie(res, name, "", 0, req);
}

function newId(prefix) {
  return `${prefix}${randomBytes(12).toString("hex")}`;
}

function publicOrigin(req) {
  const configured = env("AUTH_URL").replace(/\/$/, "");
  if (configured) return configured;
  const proto = String(req.headers["x-forwarded-proto"] || "http").split(",")[0].trim();
  const host = String(req.headers["x-forwarded-host"] || req.headers.host || "localhost").split(",")[0].trim();
  return `${proto}://${host}`;
}

export function authStatus() {
  return {
    ready: authReady(),
    google: Boolean(env("GOOGLE_CLIENT_ID") && env("GOOGLE_CLIENT_SECRET")),
    email: Boolean(env("RESEND_API_KEY") || env("EMAIL_SERVER")),
    devLinks: devMode(),
  };
}

export async function loadAccount(id) {
  return readStore(`fm:acct:${id}`);
}

async function saveAccount(account) {
  await writeJson(`fm:acct:${account.id}`, account, GUEST_TTL);
  if (account.email) await redis(["SET", `fm:email:${account.email}`, account.id]);
  if (account.googleSub) await redis(["SET", `fm:google:${account.googleSub}`, account.id]);
}

export async function loadProfile(id) {
  return (await readStore(`fm:profile:${id}`)) || {
    hidden: [],
    best: {},
    settings: null,
    mute: false,
  };
}

export async function saveProfile(id, profile) {
  const hidden = Array.isArray(profile.hidden) ? profile.hidden.map(String).slice(0, 200) : [];
  const best = profile.best && typeof profile.best === "object" ? profile.best : {};
  await writeJson(`fm:profile:${id}`, {
    hidden,
    best,
    settings: profile.settings || null,
    mute: Boolean(profile.mute),
  }, GUEST_TTL);
}

export async function ensurePlayer(req, res) {
  if (!authReady()) return null;
  const cookies = parseCookies(req);
  const accountId = unpack(cookies[SESSION_COOKIE]);
  if (accountId) {
    const account = await loadAccount(accountId);
    if (account) {
      return { id: account.id, kind: "account", email: account.email || "", name: account.name || "", createdAt: account.createdAt || 0 };
    }
  }
  let guestId = unpack(cookies[GUEST_COOKIE]);
  if (!guestId) {
    const ip = clientIp(req);
    if (!(await rateLimit(`fm:rl:guest:${ip}`, 20, 3600))) {
      const error = new Error("Too many new guest printers from this network. Try later.");
      error.status = 429;
      throw error;
    }
    guestId = newId("g");
    appendCookie(res, GUEST_COOKIE, pack(guestId), GUEST_TTL, req);
  }
  return { id: guestId, kind: "guest", email: "", name: "" };
}

async function issueSession(req, res, account) {
  appendCookie(res, SESSION_COOKIE, pack(account.id), SESSION_TTL, req);
}

async function findOrCreateAccount({ email, googleSub, name }) {
  let id = "";
  if (googleSub) id = String((await redis(["GET", `fm:google:${googleSub}`])) || "");
  if (!id && email) id = String((await redis(["GET", `fm:email:${email}`])) || "");
  if (id) {
    const existing = await loadAccount(id);
    if (existing) {
      if (email && !existing.email) existing.email = email;
      if (googleSub && !existing.googleSub) existing.googleSub = googleSub;
      if (name && !existing.name) existing.name = name;
      await saveAccount(existing);
      return existing;
    }
  }
  const account = {
    id: newId("a"),
    email: email || "",
    googleSub: googleSub || "",
    name: name || "",
    createdAt: Date.now(),
  };
  await saveAccount(account);
  return account;
}

export async function mergeGuest(guestId, accountId, mergeSession) {
  if (!guestId || !accountId || guestId === accountId) return;
  if (mergeSession) await mergeSession(guestId, accountId);
  const guestProfile = await loadProfile(guestId);
  const accountProfile = await loadProfile(accountId);
  const hidden = [...new Set([...(accountProfile.hidden || []), ...(guestProfile.hidden || [])])].slice(0, 200);
  const best = { ...(guestProfile.best || {}), ...(accountProfile.best || {}) };
  for (const [key, value] of Object.entries(guestProfile.best || {})) {
    best[key] = Math.max(Number(best[key]) || 0, Number(value) || 0);
  }
  await saveProfile(accountId, {
    hidden,
    best,
    settings: accountProfile.settings || guestProfile.settings || null,
    mute: accountProfile.mute || guestProfile.mute,
  });
}

function cleanEmail(value) {
  const email = String(value || "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 120) return "";
  return email;
}

async function sendMagicEmail(email, link) {
  const from = env("EMAIL_FROM") || "FunyMuny <login@funymuny.local>";
  if (env("RESEND_API_KEY")) {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env("RESEND_API_KEY")}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [email],
        subject: "Your FunyMuny sign-in link",
        text: `Open this link to sign in. It expires in 15 minutes.\n\n${link}\n\nIf you did not ask for this, ignore the email.`,
      }),
    });
    if (!response.ok) throw new Error("The sign-in email could not be sent.");
    return;
  }
  if (env("EMAIL_SERVER")) {
    throw new Error("EMAIL_SERVER is set, but this site sends magic links through RESEND_API_KEY.");
  }
  const error = new Error("Email sign-in is not configured yet.");
  error.status = 503;
  throw error;
}

async function finishLogin(req, res, account, mergeSession) {
  const cookies = parseCookies(req);
  const guestId = unpack(cookies[GUEST_COOKIE]);
  await mergeGuest(guestId, account.id, mergeSession);
  await issueSession(req, res, account);
  clearCookie(res, GUEST_COOKIE, req);
}

export async function handleAuth(req, res, mergeSession) {
  if (req.method === "OPTIONS") {
    res.statusCode = 204;
    res.end();
    return;
  }
  const url = new URL(req.url || "/", "http://localhost");
  const step = url.searchParams.get("step") || "me";
  try {
    if (!authReady() && step !== "me") {
      send(res, 503, { error: "Accounts need Redis and AUTH_SECRET." });
      return;
    }
    if (step === "me" && req.method === "GET") {
      if (!authReady()) {
        send(res, 200, { configured: false, kind: "guest", auth: authStatus() });
        return;
      }
      const player = await ensurePlayer(req, res);
      const profile = await loadProfile(player.id);
      send(res, 200, {
        configured: true,
        kind: player.kind,
        email: player.email,
        name: player.name,
        canRedeem: player.kind === "account",
        profile,
        auth: authStatus(),
      });
      return;
    }
    if (step === "profile" && req.method === "POST") {
      const player = await ensurePlayer(req, res);
      const body = await readJson(req);
      const current = await loadProfile(player.id);
      await saveProfile(player.id, {
        hidden: body.hidden ?? current.hidden,
        best: { ...(current.best || {}), ...(body.best || {}) },
        settings: body.settings ?? current.settings,
        mute: body.mute ?? current.mute,
      });
      send(res, 200, { ok: true, profile: await loadProfile(player.id) });
      return;
    }
    if (step === "logout" && req.method === "POST") {
      clearCookie(res, SESSION_COOKIE, req);
      send(res, 200, { ok: true });
      return;
    }
    if (step === "magic" && req.method === "POST") {
      const ip = clientIp(req);
      if (!(await rateLimit(`fm:rl:magic:${ip}`, 6, 3600))) {
        send(res, 429, { error: "Too many sign-in emails from this network." });
        return;
      }
      const body = await readJson(req);
      const email = cleanEmail(body.email);
      if (!email) {
        send(res, 400, { error: "Enter a real email address." });
        return;
      }
      const token = randomBytes(24).toString("hex");
      await writeJson(`fm:magic:${token}`, { email, createdAt: Date.now() }, 15 * 60);
      const link = `${publicOrigin(req)}/api/auth?step=magic-callback&token=${token}`;
      if (devMode() && !env("RESEND_API_KEY")) {
        send(res, 200, { ok: true, devLink: link, note: "Local dry run. Open the link to finish sign-in." });
        return;
      }
      await sendMagicEmail(email, link);
      send(res, 200, { ok: true, note: "Check your email for the sign-in link." });
      return;
    }
    if (step === "magic-callback" && req.method === "GET") {
      const token = String(url.searchParams.get("token") || "");
      const row = await readStore(`fm:magic:${token}`);
      if (!row?.email) {
        res.statusCode = 302;
        res.setHeader("Location", "/?auth=expired#aer");
        res.end();
        return;
      }
      await redis(["DEL", `fm:magic:${token}`]);
      const account = await findOrCreateAccount({ email: row.email, name: row.email.split("@")[0] });
      await finishLogin(req, res, account, mergeSession);
      res.statusCode = 302;
      res.setHeader("Location", "/?auth=ok#aer");
      res.end();
      return;
    }
    if (step === "google" && req.method === "GET") {
      if (!env("GOOGLE_CLIENT_ID") || !env("GOOGLE_CLIENT_SECRET")) {
        send(res, 503, { error: "Google sign-in is not configured yet." });
        return;
      }
      const state = randomBytes(16).toString("hex");
      appendCookie(res, STATE_COOKIE, state, 600, req);
      const redirect = `${publicOrigin(req)}/api/auth?step=google-callback`;
      const target = new URL("https://accounts.google.com/o/oauth2/v2/auth");
      target.searchParams.set("client_id", env("GOOGLE_CLIENT_ID"));
      target.searchParams.set("redirect_uri", redirect);
      target.searchParams.set("response_type", "code");
      target.searchParams.set("scope", "openid email profile");
      target.searchParams.set("state", state);
      target.searchParams.set("prompt", "select_account");
      res.statusCode = 302;
      res.setHeader("Location", target.toString());
      res.end();
      return;
    }
    if (step === "google-callback" && req.method === "GET") {
      const cookies = parseCookies(req);
      const state = url.searchParams.get("state") || "";
      const code = url.searchParams.get("code") || "";
      if (!code || !state || state !== cookies[STATE_COOKIE]) {
        res.statusCode = 302;
        res.setHeader("Location", "/?auth=google-failed#aer");
        res.end();
        return;
      }
      const redirect = `${publicOrigin(req)}/api/auth?step=google-callback`;
      const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          code,
          client_id: env("GOOGLE_CLIENT_ID"),
          client_secret: env("GOOGLE_CLIENT_SECRET"),
          redirect_uri: redirect,
          grant_type: "authorization_code",
        }),
      });
      const token = await tokenRes.json();
      if (!token.access_token) {
        res.statusCode = 302;
        res.setHeader("Location", "/?auth=google-failed#aer");
        res.end();
        return;
      }
      const profileRes = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
        headers: { Authorization: `Bearer ${token.access_token}` },
      });
      const profile = await profileRes.json();
      const email = cleanEmail(profile.email);
      if (!profile.sub || !email || profile.email_verified === false) {
        res.statusCode = 302;
        res.setHeader("Location", "/?auth=google-failed#aer");
        res.end();
        return;
      }
      const account = await findOrCreateAccount({
        email,
        googleSub: String(profile.sub),
        name: String(profile.name || email.split("@")[0]).slice(0, 40),
      });
      await finishLogin(req, res, account, mergeSession);
      clearCookie(res, STATE_COOKIE, req);
      res.statusCode = 302;
      res.setHeader("Location", "/?auth=ok#aer");
      res.end();
      return;
    }
    send(res, 400, { error: "Unknown account step." });
  } catch (error) {
    send(res, error.status || 500, { error: error.message || "The account printer jammed." });
  }
}
