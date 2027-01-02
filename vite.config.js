import { defineConfig } from "vite";
import { handleGallery } from "./api/_lib/gallery.js";
import { handleScores } from "./api/_lib/scores.js";
import { handleAdmin, handleAer, handleAuthRoute, handleFaucet, handleStatus } from "./api/_lib/routes.js";
import cronHandler from "./api/cron.js";
import { loadSoladaStats } from "./api/_lib/solada.js";
import { send } from "./api/_lib/guard.js";

function apiPlugin() {
  return {
    name: "funymuny-api",
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const path = (req.url || "").split("?")[0];
        try {
          if (path === "/api/status") {
            await handleStatus(req, res);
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
          if (path === "/api/aer") {
            await handleAer(req, res);
            return;
          }
          if (path === "/api/auth") {
            await handleAuthRoute(req, res);
            return;
          }
          if (path === "/api/faucet") {
            await handleFaucet(req, res);
            return;
          }
          if (path === "/api/admin") {
            await handleAdmin(req, res);
            return;
          }
          if (path === "/api/cron") {
            await cronHandler(req, res);
            return;
          }
          if (path === "/api/solada") {
            const stats = await loadSoladaStats();
            res.statusCode = 200;
            res.setHeader("Content-Type", "application/json; charset=utf-8");
            res.setHeader("Cache-Control", "no-store");
            res.end(JSON.stringify(stats));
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
