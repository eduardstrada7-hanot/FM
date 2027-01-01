import { defineConfig } from "vite";
import { handleMintApi } from "./server/mint.js";

function mintApiPlugin() {
  const attach = (server) => {
    server.middlewares.use(async (req, res, next) => {
      const handled = await handleMintApi(req, res);
      if (!handled) next();
    });
  };
  return {
    name: "funymuny-mint-api",
    configureServer: attach,
    configurePreviewServer: attach,
  };
}

export default defineConfig({
  plugins: [mintApiPlugin()],
});
