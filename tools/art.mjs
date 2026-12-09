// Ảnh AI → ảnh pixel cho giao diện 2D (đảo nhà, hải đồ, bản đồ vùng, công trình, biểu tượng, thân tàu nhìn ngang).
// Nguồn: art/src/*.webp (ảnh gốc từ ChatGPT/Gemini, giữ lại để chạy lại khi đổi thông số).
// Đích: src/art/*.png (Vite gắn hash khi build), src/ui/art.ts (tự sinh: đường dẫn + kích thước), public/icons/* (biểu tượng app).
//
// Mỗi ảnh:
// 1. Hạ về lưới pixel đều: chia khối f×f, mỗi khối lấy điểm ảnh gần trung vị nhất (giữ nét viền, không nhòe như lấy trung bình).
//    Ảnh AI "pixel art" không nằm trên lưới chuẩn (ô 3–4 px, lệch dần), nên không dò lưới mà hạ theo hệ số cố định.
// 2. Tấm sprite nền hồng #FF00FF: tách nền, gọt viền hồng còn sót, cắt theo cột × hàng ở các khe trống rộng nhất, bỏ phần thừa.
// 3. Nén bảng màu ≤ 256 màu, không hoà sắc (libimagequant qua sharp).
// Chạy: npm run art
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import sharp from "sharp";

const SRC = "art/src";
const OUT = "src/art";
const ICONS = "public/icons";
mkdirSync(OUT, { recursive: true });
mkdirSync(ICONS, { recursive: true });

/** Ảnh nền: hệ số hạ f (ảnh cao ~880 px → ~295 dòng, khớp độ phân giải cảnh 3D ~300 dòng). */
const MAPS = [
  { src: "world", out: "world", f: 3 },
  { src: "region-1-1", out: "region-1-1", f: 3 },
  { src: "region-1-2", out: "region-1-2", f: 3 },
  { src: "region-1-3", out: "region-1-3", f: 3 },
  { src: "home-island", out: "home", f: 3 },
  { src: "splash", out: "splash", f: 3 },
];

/** Tấm sprite nền hồng: số cột × hàng, tên từng ô theo thứ tự đọc (trái → phải, trên → dưới). */
const SHEETS = [
  { src: "buildings", f: 6, cols: 3, rows: 2, names: ["b-lighthouse", "b-forge", "b-vault", "b-shipyard", "b-market", "b-tavern"] },
  {
    src: "icons-gear", f: 4, cols: 4, rows: 4,
    names: [
      "g-cannon-bronze", "g-cannon-iron", "g-cannon-double", "g-cannon-storm",
      "g-sail-canvas", "g-sail-red", "g-sail-skull", "g-sail-gold",
      "g-hull-wood", "g-hull-iron", "g-bow-ram", "g-bow-figure",
      "g-wheel-wood", "g-wheel-brass", "g-spyglass", "g-anchor",
    ],
  },
  {
    src: "icons-items", f: 4, cols: 4, rows: 4,
    names: [
      "i-rum", "i-silk", "i-spice", "i-tea",
      "i-ivory", "i-coconut", "i-fur", "i-pearls",
      "i-gem-blue", "i-gem-purple", "i-scrap", "i-map",
      "i-chest-wood", "i-chest-iron", "i-chest-gold", "i-chest-cursed",
    ],
  },
  { src: "hulls", f: 3, cols: 3, rows: 1, names: ["hull-sloop", "hull-brig", "hull-galleon"] },
  { src: "crew", f: 4, cols: 4, rows: 2, names: ["crew-cook", "crew-lookout", "crew-gunner", "crew-navigator", "crew-carpenter", "crew-surgeon", "crew-quartermaster", "crew-parrot"] },
];

async function load(name) {
  const { data, info } = await sharp(readFileSync(`${SRC}/${name}.webp`)).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, w: info.width, h: info.height };
}

/** Khối f×f → điểm ảnh gần trung vị nhất của khối (theo tổng |ΔR|+|ΔG|+|ΔB|). */
function medoid(img, f) {
  const w = Math.floor(img.w / f), h = Math.floor(img.h / f), n = f * f;
  const out = new Uint8Array(w * h * 3);
  const R = new Uint8Array(n), G = new Uint8Array(n), B = new Uint8Array(n);
  const sr = new Uint8Array(n), sg = new Uint8Array(n), sb = new Uint8Array(n);
  const mid = (a) => {
    a.sort();
    return n % 2 ? a[(n - 1) / 2] : (a[n / 2 - 1] + a[n / 2]) / 2;
  };
  for (let by = 0; by < h; by++)
    for (let bx = 0; bx < w; bx++) {
      let k = 0;
      for (let y = 0; y < f; y++)
        for (let x = 0; x < f; x++) {
          const i = ((by * f + y) * img.w + bx * f + x) * 3;
          R[k] = img.data[i];
          G[k] = img.data[i + 1];
          B[k] = img.data[i + 2];
          k++;
        }
      sr.set(R);
      sg.set(G);
      sb.set(B);
      const mr = mid(sr), mg = mid(sg), mb = mid(sb);
      let best = 0, bd = Infinity;
      for (let j = 0; j < n; j++) {
        const d = Math.abs(R[j] - mr) + Math.abs(G[j] - mg) + Math.abs(B[j] - mb);
        if (d < bd) {
          bd = d;
          best = j;
        }
      }
      const o = (by * w + bx) * 3;
      out[o] = R[best];
      out[o + 1] = G[best];
      out[o + 2] = B[best];
    }
  return { data: out, w, h };
}

/** Nền hồng #FF00FF. Màu tím/hồng thật của vật (ngọc tím, lụa hồng, san hô) có R thấp hơn hoặc lệch R−B lớn nên không bị xoá. */
const isKey = (r, g, b) => r > 165 && b > 165 && g < 110 && Math.abs(r - b) < 75;
/** Viền pha hồng còn sót sát nền. */
const isFringe = (r, g, b) => r > 130 && b > 105 && g < 125 && r - g > 65 && b - g > 45 && Math.abs(r - b) < 95;

function keyOut(img) {
  const { w, h } = img;
  const out = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const r = img.data[i * 3], g = img.data[i * 3 + 1], b = img.data[i * 3 + 2];
    out[i * 4] = r;
    out[i * 4 + 1] = g;
    out[i * 4 + 2] = b;
    // nền hồng, và lỗ hồng lọt qua lan can, khe cột (màu pha hồng sáng) cũng là nền
    out[i * 4 + 3] = isKey(r, g, b) || isFringe(r, g, b) ? 0 : 255;
  }
  // gọt viền hồng: điểm đục sát điểm trong suốt mà màu pha hồng → trong suốt (2 lượt)
  for (let pass = 0; pass < 2; pass++) {
    const kill = [];
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (!out[i * 4 + 3]) continue;
        const edge = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => {
          const X = x + dx, Y = y + dy;
          return X < 0 || Y < 0 || X >= w || Y >= h || out[(Y * w + X) * 4 + 3] === 0;
        });
        if (edge && isFringe(out[i * 4], out[i * 4 + 1], out[i * 4 + 2])) kill.push(i);
      }
    for (const i of kill) out[i * 4 + 3] = 0;
  }
  // viền tối ám tím (nét viền xanh than pha nền hồng): tô lại thành màu viền, giữ dáng vật.
  // Ngọc tím, rương ma có B ≫ R nên không bị đổi.
  const tinted = (r, g, b) => g < 50 && r > 36 && b > 56 && Math.abs(r - b) < 56;
  const fixed = new Uint8Array(w * h);
  for (let pass = 0; pass < 2; pass++) {
    const hit = [];
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (!out[i * 4 + 3] || fixed[i]) continue;
        const near = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => {
          const X = x + dx, Y = y + dy;
          if (X < 0 || Y < 0 || X >= w || Y >= h) return true;
          const j = Y * w + X;
          return out[j * 4 + 3] === 0 || fixed[j] === 1;
        });
        if (near && tinted(out[i * 4], out[i * 4 + 1], out[i * 4 + 2])) hit.push(i);
      }
    for (const i of hit) {
      out[i * 4] = 14;
      out[i * 4 + 1] = 12;
      out[i * 4 + 2] = 36;
      fixed[i] = 1;
    }
  }
  // điểm lẻ loi (1 điểm đục không có hàng xóm đục) là nhiễu
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (!out[i * 4 + 3]) continue;
      let nb = 0;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          const X = x + dx, Y = y + dy;
          if (X >= 0 && Y >= 0 && X < w && Y < h && out[(Y * w + X) * 4 + 3]) nb++;
        }
      if (nb === 0) out[i * 4 + 3] = 0;
    }
  return { data: out, w, h };
}

/** Vị trí cắt: các khe trống (cột/hàng không có điểm đục) rộng nhất, lấy n−1 khe ở giữa vật; thiếu khe thì chia đều. */
function cuts(occ, n) {
  const len = occ.length;
  const runs = [];
  let s = -1;
  for (let i = 0; i <= len; i++) {
    const empty = i < len && occ[i] <= 1;
    if (empty && s < 0) s = i;
    if (!empty && s >= 0) {
      if (s > 0 && i < len) runs.push({ a: s, b: i, w: i - s });
      s = -1;
    }
  }
  const pick = runs.sort((p, q) => q.w - p.w).slice(0, n - 1).sort((p, q) => p.a - q.a);
  const pos = pick.length === n - 1 ? pick.map((r) => Math.round((r.a + r.b) / 2)) : Array.from({ length: n - 1 }, (_, k) => Math.round(((k + 1) * len) / n));
  return [0, ...pos, len];
}

function crop(img, x0, y0, x1, y1) {
  const w = x1 - x0, h = y1 - y0;
  const out = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) out.set(img.data.subarray(((y0 + y) * img.w + x0) * 4, ((y0 + y) * img.w + x1) * 4), y * w * 4);
  return { data: out, w, h };
}

/** Gọt phần trong suốt quanh vật. */
function trim(img) {
  let x0 = img.w, y0 = img.h, x1 = -1, y1 = -1;
  for (let y = 0; y < img.h; y++)
    for (let x = 0; x < img.w; x++)
      if (img.data[(y * img.w + x) * 4 + 3]) {
        x0 = Math.min(x0, x);
        y0 = Math.min(y0, y);
        x1 = Math.max(x1, x);
        y1 = Math.max(y1, y);
      }
  return x1 < 0 ? null : crop(img, x0, y0, x1 + 1, y1 + 1);
}

async function writePng(img, ch, file) {
  await sharp(Buffer.from(img.data), { raw: { width: img.w, height: img.h, channels: ch } })
    .png({ palette: true, colours: 256, dither: 0, compressionLevel: 9, effort: 10 })
    .toFile(file);
}

const index = {};
let bytes = 0;
const add = (name, img) => {
  index[name] = { w: img.w, h: img.h };
};

for (const M of MAPS) {
  const img = medoid(await load(M.src), M.f);
  await writePng(img, 3, `${OUT}/${M.out}.png`);
  add(M.out, img);
}

for (const S of SHEETS) {
  const img = keyOut(medoid(await load(S.src), S.f));
  const colOcc = new Uint32Array(img.w), rowOcc = new Uint32Array(img.h);
  for (let y = 0; y < img.h; y++)
    for (let x = 0; x < img.w; x++)
      if (img.data[(y * img.w + x) * 4 + 3]) {
        colOcc[x]++;
        rowOcc[y]++;
      }
  const cx = cuts(colOcc, S.cols), cy = cuts(rowOcc, S.rows);
  for (let r = 0; r < S.rows; r++)
    for (let c = 0; c < S.cols; c++) {
      const name = S.names[r * S.cols + c];
      const cell = trim(crop(img, cx[c], cy[r], cx[c + 1], cy[r + 1]));
      if (!name || !cell) {
        console.warn(`  bỏ qua ô ${S.src} ${c},${r}`);
        continue;
      }
      await writePng(cell, 4, `${OUT}/${name}.png`);
      add(name, cell);
    }
}

// biểu tượng app (PWA, màn hình chính iOS/Android): giữ mịn, không hạ lưới
for (const [size, file] of [[512, "icon-512.png"], [192, "icon-192.png"], [180, "apple-touch-icon.png"], [32, "favicon-32.png"]]) {
  await sharp(readFileSync(`${SRC}/app-icon.webp`)).resize(size, size, { kernel: "lanczos3" }).png({ compressionLevel: 9 }).toFile(`${ICONS}/${file}`);
}

const names = Object.keys(index).sort();
const ident = (n) => n.replace(/-(\w)/g, (_, c) => c.toUpperCase());
const ts = `// Tự sinh bởi tools/art.mjs (npm run art) — đừng sửa tay.
// Ảnh pixel cho giao diện 2D; Vite gắn hash vào tên file khi build.
${names.map((n) => `import ${ident(n)} from "../art/${n}.png";`).join("\n")}

export interface ArtInfo {
  src: string;
  /** Kích thước ảnh (pixel nghệ thuật, sau khi hạ lưới). */
  w: number;
  h: number;
}

export const ART = {
${names.map((n) => `  "${n}": { src: ${ident(n)}, w: ${index[n].w}, h: ${index[n].h} },`).join("\n")}
} satisfies Record<string, ArtInfo>;

export type ArtName = keyof typeof ART;
`;
writeFileSync("src/ui/art.ts", ts);
for (const n of names) bytes += readFileSync(`${OUT}/${n}.png`).length;
console.log(`art: ${names.length} ảnh, ${(bytes / 1024).toFixed(0)} KB → ${OUT}/, src/ui/art.ts; biểu tượng app → ${ICONS}/`);
