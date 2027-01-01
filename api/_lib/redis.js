function redisUrl() {
  return (process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || "").trim();
}

function redisToken() {
  return (process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || "").trim();
}

export function redisConfigured() {
  return Boolean(redisUrl() && redisToken());
}

export async function redis(command) {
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
