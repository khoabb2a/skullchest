// Chặn bản build nếu có file ảnh, âm thanh hay mô hình nạp từ ngoài. Ngoại lệ duy nhất: font chữ.
// Chạy sau vite build (npm run build tự gọi).
import { readdirSync, statSync } from "node:fs";
import { extname, join, relative } from "node:path";

const DIST = new URL("../dist/", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const FORBIDDEN = new Set([".png", ".jpg", ".jpeg", ".gif", ".webp", ".avif", ".bmp", ".svg", ".mp3", ".wav", ".ogg", ".m4a", ".aac", ".glb", ".gltf", ".obj", ".fbx"]);
const FONTS = new Set([".woff", ".woff2", ".ttf", ".otf"]);

function walk(dir) {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

let files;
try {
  files = walk(DIST);
} catch {
  console.error("Không thấy thư mục dist/. Chạy vite build trước.");
  process.exit(1);
}

const bad = files.filter((f) => FORBIDDEN.has(extname(f).toLowerCase()));
const fonts = files.filter((f) => FONTS.has(extname(f).toLowerCase()));
const total = files.reduce((s, f) => s + statSync(f).size, 0);

if (bad.length) {
  console.error("Có asset ngoài trong bản build (vi phạm quy tắc vẽ bằng code):");
  for (const f of bad) console.error("  " + relative(DIST, f));
  process.exit(1);
}
console.log(`check-assets: OK — ${files.length} file, ${(total / 1024 / 1024).toFixed(2)} MB, ${fonts.length} font, không có ảnh/âm thanh/mô hình.`);
if (total > 8 * 1024 * 1024) {
  console.error("Bản build vượt ngân sách 8 MB trong GDD.");
  process.exit(1);
}
