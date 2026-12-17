import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";

const sdkEntry = fileURLToPath(new URL("../sdk/ts/src/index.ts", import.meta.url));
const sdkRoot = fileURLToPath(new URL("../sdk/ts", import.meta.url));

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { "@astrolend/sdk": sdkEntry },
  },
  server: {
    port: 5182,
    fs: { allow: [".", sdkRoot] },
    proxy: {
      "/api/mainnet-rpc": {
        target: "https://rpc.gno.land",
        changeOrigin: true,
        rewrite: () => "/",
      },
      "/api/mainnet-pull": {
        target: "https://stable.astroteam.site",
        changeOrigin: true,
      },
      "/api/onyx-rpc": {
        target: "https://rpc.onyx.testnets.gno.land",
        changeOrigin: true,
        rewrite: () => "/",
      },
      "/api/pull": {
        target: "https://www.astroteam.site",
        changeOrigin: true,
      },
      "/api/indexer": {
        target: "http://127.0.0.1:8195",
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/api\/indexer/, ""),
      },
      "/api/solvency": {
        target: "http://127.0.0.1:8196",
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/api\/solvency/, ""),
      },
    },
  },
  build: {
    target: "es2022",
    chunkSizeWarningLimit: 900,
  },
});
