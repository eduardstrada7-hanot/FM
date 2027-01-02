import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { handleMintApi } from "./server/mint.js";
import { handleGallery } from "./api/_lib/gallery.js";
import { handleScores } from "./api/_lib/scores.js";
import { handleAdmin, handleAer, handleAuthRoute, handleFaucet, handleStatus } from "./api/_lib/routes.js";
import cronHandler from "./api/cron.js";
import { loadSoladaStats } from "./api/_lib/solada.js";

const root = resolve(fileURLToPath(new URL("./dist", import.meta.url)));
const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
};

const server = createServer(async (req, res) => {
  if (await handleMintApi(req, res)) return;
  const url = new URL(req.url || "/", "http://localhost");
  if (url.pathname === "/api/status") {
    await handleStatus(req, res);
    return;
  }
  if (url.pathname === "/api/scores") {
    await handleScores(req, res);
    return;
  }
  if (url.pathname === "/api/gallery" || url.pathname === "/api/gallery/like" || url.pathname === "/api/gallery/report") {
    await handleGallery(req, res);
    return;
  }
  if (url.pathname === "/api/aer") {
    await handleAer(req, res);
    return;
  }
  if (url.pathname === "/api/auth") {
    await handleAuthRoute(req, res);
    return;
  }
  if (url.pathname === "/api/faucet") {
    await handleFaucet(req, res);
    return;
  }
  if (url.pathname === "/api/admin") {
    await handleAdmin(req, res);
    return;
  }
  if (url.pathname === "/api/cron") {
    await cronHandler(req, res);
    return;
  }
  if (url.pathname === "/api/solada") {
    const stats = await loadSoladaStats();
    res.statusCode = 200;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=60");
    res.end(JSON.stringify(stats));
    return;
  }
  const relative = url.pathname === "/" ? "index.html" : decodeURIComponent(url.pathname).replace(/^\/+/, "");
  const file = resolve(root, normalize(relative));
  if (file !== root && !file.startsWith(root + sep)) {
    res.statusCode = 400;
    res.end("Bad path");
    return;
  }
  try {
    const body = await readFile(file);
    res.statusCode = 200;
    res.setHeader("Content-Type", types[extname(file)] || "application/octet-stream");
    res.end(body);
  } catch {
    const body = await readFile(join(root, "index.html"));
    res.statusCode = 200;
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.end(body);
  }
});

const port = Number(process.env.PORT || 4173);
server.listen(port, "0.0.0.0", () => {
  console.log(`FunyMuny listening on ${port}`);
});
