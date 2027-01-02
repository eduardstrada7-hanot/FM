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
    // Hobby cron runs once a day at 01:05 UTC. Settlement stays idempotent, and
    // a late or early tick still cannot close a week before Sunday 8:00 PM New York.
    send(res, 200, { configured: true, schedule: "5 1 * * *", ...(await closeDueWeeks({ source: "cron" })) });
  } catch (error) {
    send(res, error.status || 500, { error: error.message || "The contest close jammed." });
  }
}
