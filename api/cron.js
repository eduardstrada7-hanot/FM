import { closeDueWeeks, cronAuthorized } from "./_lib/contest.js";
import { send } from "./_lib/guard.js";
import { redisConfigured } from "./_lib/redis.js";

export default async function handler(req, res) {
  if (req.method !== "GET" && req.method !== "POST") {
    send(res, 405, { error: "Use GET or POST." });
    return;
  }
  if (!cronAuthorized(req)) {
    send(res, 401, { error: "Cron secret required." });
    return;
  }
  if (!redisConfigured()) {
    send(res, 200, { configured: false, closed: [] });
    return;
  }
  try {
    send(res, 200, { configured: true, ...(await closeDueWeeks({ source: "cron" })) });
  } catch (error) {
    send(res, error.status || 500, { error: error.message || "The contest close jammed." });
  }
}
