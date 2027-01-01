import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { handleMintApi } from "./server/mint.js";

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
