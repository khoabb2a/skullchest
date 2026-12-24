// Bản dịch có đủ không: mọi câu tiếng Việt trong mã (tools/lang-scan.mjs) phải có trong src/i18n/en.ts, và ngược lại.
// Số trong câu phải khớp, số chỗ ghép {} phải bằng nhau. Chạy: npm run lang-check
import { createServer } from "vite";
import { scan, VI } from "./lang-scan.mjs";

const vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: "custom", logLevel: "error", optimizeDeps: { noDiscovery: true } });
const { EN, PARTS } = await vite.ssrLoadModule("/src/i18n/en.ts");
const found = scan(), bad = [];
const holes = (s) => (s.match(/\{[n\d]?\}/g) ?? []).length, nums = (s) => (s.replace(/\{\d\}/g, "").match(/\d+/g) ?? []).sort().join(" ");

const KEEP = new Set(["Tiếng Việt"]); // tên ngôn ngữ, ghi nguyên ở nút đổi tiếng
const lack = [...found].filter(([k]) => !(k in EN) && !KEEP.has(k));
for (const [k, w] of lack) bad.push(`thiếu: ${JSON.stringify(k)} (${[...w].join(", ")})`);
for (const k of Object.keys(EN)) if (!found.has(k)) bad.push(`không còn dùng: ${JSON.stringify(k)}`);
for (const k of Object.keys(PARTS)) if (found.has(k)) bad.push(`ghi hai chỗ, bỏ ở PARTS: ${JSON.stringify(k)}`);
for (const [k, v] of Object.entries({ ...EN, ...PARTS })) {
  if (holes(k) !== holes(v)) bad.push(`lệch chỗ ghép: ${JSON.stringify(k)} → ${JSON.stringify(v)}`);
  if (/\d{2,}/.test(nums(k)) && nums(k) !== nums(v)) bad.push(`lệch số: ${JSON.stringify(k)} → ${JSON.stringify(v)}`);
  if (VI.test(v)) bad.push(`câu dịch còn tiếng Việt: ${JSON.stringify(v)}`);
}
await vite.close();
console.log(bad.join("\n"));
console.log(`lang-check: ${bad.length ? `${bad.length} chỗ cần sửa` : "OK"} — ${found.size} câu trong mã, ${Object.keys(EN).length + Object.keys(PARTS).length} câu dịch`);
process.exit(bad.length ? 1 : 0);
