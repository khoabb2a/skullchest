// Gom mọi câu tiếng Việt mà người chơi có thể thấy: chữ trong mã (src/**/*.ts, trừ shader) và index.html.
// Một câu có phần ghép thêm (`Đợt ${n}`) thành mẫu "Đợt {}". Dùng cho tools/lang-check.mjs và lúc viết bản dịch:
//   node tools/lang-scan.mjs [chữ trong tên file]
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { parseSync } from "vite";

export const VI = /[àáảãạăằắẳẵặâầấẩẫậđèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵ]/i;
/** Thư mục, file không có chữ cho người chơi (shader, bản chép ngoài, bản dịch). */
const SKIP = /src\/(vendor|render|i18n|audio)\//;
/** Hàm trả về thẻ HTML: cắt câu ở đó. */
const HTML_FN = /^(ic|pic|chips?|costHtml|bigStars|stars|meter|ring|bar|shipImg|itemImg|img|face|rarIcon)\b/;

const files = (dir) => readdirSync(dir).flatMap((f) => { const p = join(dir, f); return statSync(p).isDirectory() ? files(p) : p.endsWith(".ts") && !p.endsWith(".d.ts") ? [p] : []; });

/** Cắt một đoạn HTML (chỗ ghép là "{}", thẻ do hàm trả về là \u0001) thành các câu: chữ giữa hai thẻ và nhãn title, aria-label, placeholder. */
export function pieces(html) {
  const out = [];
  for (const m of html.matchAll(/\b(?:title|aria-label|placeholder|alt)="([^"]*)"/g)) out.push(m[1]);
  for (const t of html.replace(/<!--[\s\S]*?-->/g, "").split(/<[^>]*>|\u0001/)) out.push(t);
  // chữ đứng sau một thẻ bị cắt dở (`<b class="` ghép ở chỗ khác)
  return out.map((s) => s.replace(/^[^<>"=]*">/, "").replace(/\s+/g, " ").trim()).filter((s) => VI.test(s) && !/[<>]/.test(s));
}

export function scan() {
  const found = new Map(), add = (k, where) => { if (!found.has(k)) found.set(k, new Set()); found.get(k).add(where); };
  for (const f of files("src")) {
    if (SKIP.test(f)) continue;
    const src = readFileSync(f, "utf8"), take = (t) => { for (const s of pieces(t)) add(s, f); };
    /** Chữ của một biểu thức: chuỗi, mẫu ghép, hoặc cộng chuỗi; null nếu không phải chữ. */
    const text = (n) => {
      if (n.type === "Literal") return typeof n.value === "string" ? n.value : null;
      if (n.type === "TemplateLiteral") return n.quasis.map((q, i) => q.value.cooked + (i < n.expressions.length ? hole(n.expressions[i]) : "")).join("");
      if (n.type === "BinaryExpression" && n.operator === "+") {
        const a = text(n.left), b = text(n.right);
        return a === null && b === null ? null : (a ?? hole(n.left)) + (b ?? hole(n.right));
      }
      return null;
    };
    const hole = (e) => (HTML_FN.test(src.slice(e.start, e.end)) ? "\u0001" : "{}");
    const visit = (n, inside) => {
      if (!n || typeof n !== "object") return;
      if (Array.isArray(n)) return n.forEach((c) => visit(c, false));
      const t = !inside && typeof n.type === "string" ? text(n) : null;
      if (t !== null) take(t);
      for (const k in n) if (k !== "type" && typeof n[k] === "object") visit(n[k], n.type === "BinaryExpression" && t !== null && text(n[k]) !== null);
    };
    visit(parseSync(f, src).program, false);
  }
  const html = readFileSync("index.html", "utf8").replace(/<style>[\s\S]*?<\/style>|<svg[\s\S]*?<\/svg>|<head>[\s\S]*?<title>/g, "");
  for (const s of pieces(html)) add(s, "index.html");
  return found;
}

if (process.argv[1]?.endsWith("lang-scan.mjs")) {
  const F = scan(), by = {}, only = process.argv[2] ?? "";
  for (const [k, w] of F) (by[[...w][0]] ??= []).push(k);
  for (const [f, l] of Object.entries(by)) if (f.includes(only)) console.log(`\n## ${f}\n${l.join("\n")}`);
  console.error(F.size, "câu", [...F.keys()].reduce((a, s) => a + s.length, 0), "chữ");
}
