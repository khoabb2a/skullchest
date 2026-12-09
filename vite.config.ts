import { defineConfig } from "vite";

// base "./" để bản build chạy được trong WebView của Capacitor (đường dẫn tương đối).
export default defineConfig({
  base: "./",
  server: { host: true, port: 5173 },
  preview: { host: true, port: 4173 },
  build: {
    target: "es2022",
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 1500,
  },
});
