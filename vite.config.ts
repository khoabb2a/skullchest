import { createHash } from "node:crypto";
import { readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { defineConfig, type Plugin } from "vite";

/** Các file trong public/ (biểu tượng app, manifest) — chép thẳng vào bản build, không qua bundle. */
function publicFiles(dir = "public"): string[] {
  const walk = (d: string): string[] => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [relative(dir, join(d, f)).replace(/\\/g, "/")]));
  try {
    return walk(dir);
  } catch {
    return [];
  }
}

/**
 * Service worker tự sinh khi build (sw.js): lưu sẵn mọi file của bản build để mở app từ màn hình chính không cần mạng.
 * Trang (index.html) luôn hỏi mạng trước rồi mới dùng bản lưu, nên bản mới lên Vercel là thấy ngay; file trong assets/
 * có hash trong tên nên lấy từ bộ nhớ đệm trước. Tên bộ nhớ đệm đổi theo nội dung bản build, bản cũ tự xoá.
 */
function serviceWorker(): Plugin {
  return {
    name: "rdl-service-worker",
    apply: "build",
    generateBundle(_opts, bundle) {
      const built = Object.keys(bundle).filter((f) => !f.endsWith(".map") && f !== "index.html");
      const files = ["./", ...built, ...publicFiles().filter((f) => f !== "sw.js")];
      const version = createHash("sha256").update(files.join("|") + Object.values(bundle).map((b) => ("code" in b ? b.code.length : 0)).join(",")).digest("hex").slice(0, 12);
      const source = `// Tự sinh bởi vite.config.ts — đừng sửa tay.
const CACHE = "rdl-${version}";
const FILES = ${JSON.stringify(files)};
// bỏ qua Vary: thẻ script gửi kèm Origin còn lúc lưu thì không, so cả đầu đề là trượt và mất mạng không mở được
const ANY = { ignoreVary: true };
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith("rdl-") && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const r = e.request;
  if (r.method !== "GET" || new URL(r.url).origin !== self.location.origin) return;
  if (r.mode === "navigate") {
    e.respondWith(
      fetch(r)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put("./", copy));
          return res;
        })
        .catch(() => caches.match("./", ANY).then((hit) => hit || Response.error())),
    );
    return;
  }
  e.respondWith(caches.match(r, ANY).then((hit) => hit || fetch(r)));
});
`;
      this.emitFile({ type: "asset", fileName: "sw.js", source });
    },
  };
}

// base "./" để bản build chạy được trong WebView của Capacitor (đường dẫn tương đối).
export default defineConfig({
  // chỉ đưa địa chỉ máy chủ vào mã trang; mặc định Vite chép cả biến VITE_VERCEL_* (lời ghi commit, mã dự án) vào file công khai
  envPrefix: "VITE_SUPABASE_",
  base: "./",
  plugins: [serviceWorker()],
  server: { host: true, port: 5173 },
  preview: { host: true, port: 4173 },
  build: {
    target: "es2022",
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 1500,
  },
});
