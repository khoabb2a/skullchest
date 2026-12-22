// Sinh src/ui/art.ts từ mọi ảnh đang có trong src/art/ (dùng chung cho npm run art và npm run art3d).
import { readdirSync, readFileSync, writeFileSync } from "node:fs";

const DIR = "src/art";
const size = (f) => {
  const b = readFileSync(`${DIR}/${f}`);
  return [b.readUInt32BE(16), b.readUInt32BE(20), b.length];
};
const ident = (n) => n.replace(/-(\w)/g, (_, c) => c.toUpperCase());

export function writeIndex() {
  const names = readdirSync(DIR).filter((f) => f.endsWith(".png")).map((f) => f.slice(0, -4)).sort();
  let bytes = 0;
  const rows = names.map((n) => {
    const [w, h, len] = size(`${n}.png`);
    bytes += len;
    return `  "${n}": { src: ${ident(n)}, w: ${w}, h: ${h} },`;
  });
  writeFileSync("src/ui/art.ts", `// Tự sinh bởi tools/art-index.mjs (npm run art, npm run art3d) — đừng sửa tay.
// Ảnh pixel cho giao diện 2D; Vite gắn hash vào tên file khi build.
${names.map((n) => `import ${ident(n)} from "../art/${n}.png";`).join("\n")}

export interface ArtInfo {
  src: string;
  /** Kích thước ảnh (pixel nghệ thuật). */
  w: number;
  h: number;
}

export const ART = {
${rows.join("\n")}
} satisfies Record<string, ArtInfo>;

export type ArtName = keyof typeof ART;
`);
  return { count: names.length, bytes };
}
