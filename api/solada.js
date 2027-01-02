import { loadSoladaStats } from "./_lib/solada.js";
import { send } from "./_lib/guard.js";

export default async function handler(req, res) {
  if (req.method !== "GET") {
    send(res, 405, { error: "Use GET." });
    return;
  }
  const stats = await loadSoladaStats();
  res.statusCode = 200;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "public, max-age=60, s-maxage=300");
  res.end(JSON.stringify(stats));
}
