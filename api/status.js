import { send, weekKey } from "./_lib/guard.js";
import { redisConfigured } from "./_lib/redis.js";

export default function handler(req, res) {
  send(res, 200, { configured: redisConfigured(), week: weekKey() });
}
