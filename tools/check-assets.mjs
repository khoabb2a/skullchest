// Kiểm bản build (npm run build tự gọi sau vite build).
// - Cảnh 3D, hiệu ứng, âm thanh vẫn dựng bằng code: chặn mọi file âm thanh, mô hình 3D.
// - Ảnh chỉ được dùng cho giao diện 2D: tranh AI đã hạ lưới pixel (src/art → assets/, sinh bằng npm run art)
//   và biểu tượng app (public/icons → icons/). Ảnh nằm chỗ khác, hoặc định dạng khác PNG/WebP, là lỗi.
// - Ngân sách: cả bản build ≤ 8 MB, riêng ảnh ≤ 4 MB (3 MB cho một bộ tranh; tạm nới khi bộ pixel và bộ nét cao còn đi song song).
import { readdirSync, statSync } from "node:fs";
import { extname, join, relative } from "node:path";

const DIST = new URL("../dist/", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const IMAGES = new Set([".png", ".webp"]);
const FORBIDDEN = new Set([".jpg", ".jpeg", ".gif", ".avif", ".bmp", ".svg", ".mp3", ".wav", ".ogg", ".m4a", ".aac", ".glb", ".gltf", ".obj", ".fbx"]);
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

const rel = (f) => relative(DIST, f).replace(/\\/g, "/");
const bad = files.filter((f) => FORBIDDEN.has(extname(f).toLowerCase()));
const images = files.filter((f) => IMAGES.has(extname(f).toLowerCase()));
const stray = images.filter((f) => !/^(assets|icons)\//.test(rel(f)));
const fonts = files.filter((f) => FONTS.has(extname(f).toLowerCase()));
const size = (list) => list.reduce((s, f) => s + statSync(f).size, 0);
const total = size(files), imgBytes = size(images);

if (bad.length || stray.length) {
  console.error("Bản build có file không được phép (âm thanh, mô hình, ảnh định dạng lạ hoặc ảnh ngoài assets/ và icons/):");
  for (const f of [...bad, ...stray]) console.error("  " + rel(f));
  process.exit(1);
}
const mb = (b) => (b / 1024 / 1024).toFixed(2);
console.log(`check-assets: OK — ${files.length} file, ${mb(total)} MB, ${fonts.length} font, ${images.length} ảnh giao diện (${mb(imgBytes)} MB), không có âm thanh/mô hình.`);
if (total > 8 * 1024 * 1024) {
  console.error("Bản build vượt ngân sách 8 MB trong GDD.");
  process.exit(1);
}
if (imgBytes > 4 * 1024 * 1024) {
  console.error("Ảnh giao diện vượt ngân sách 4 MB.");
  process.exit(1);
}
