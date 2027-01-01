import { defineConfig } from "vite";
import { handleGallery } from "./api/_lib/gallery.js";
import { handleScores } from "./api/_lib/scores.js";
import { send, weekKey } from "./api/_lib/guard.js";
import { redisConfigured } from "./api/_lib/redis.js";

function apiPlugin() {
  return {
    name: "funymuny-api",
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const path = (req.url || "").split("?")[0];
        try {
          if (path === "/api/status") {
            send(res, 200, { configured: redisConfigured(), week: weekKey() });
            return;
          }
          if (path === "/api/scores") {
            await handleScores(req, res);
            return;
          }
          if (path === "/api/gallery" || path === "/api/gallery/like" || path === "/api/gallery/report") {
            await handleGallery(req, res);
            return;
          }
        } catch {
          send(res, 500, { error: "The local printer jammed." });
          return;
        }
        next();
      });
    },
  };
}

export default defineConfig({
  plugins: [apiPlugin()],
});
