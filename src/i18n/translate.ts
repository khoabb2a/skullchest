// Tra câu tiếng Việt ra câu của ngôn ngữ khác. Không đụng DOM, chạy được trên Node (tools/lang-check.mjs).
//  - câu trọn vẹn: tra thẳng;
//  - câu có chỗ ghép: khóa "Đợt {} · {}" khớp "Đợt 3 · 1.250", phần nằm trong chỗ ghép lại được dịch tiếp;
//    câu dịch dùng "{}" theo thứ tự, hoặc {1}, {2} khi cần đổi chỗ, và {s} cho số nhiều ("{} ship{s}");
//  - còn lại: ghép từ các cụm đã biết ("Hắc" + "Râu Rậm"). Không ghép nổi thì giữ nguyên và ghi vào `missing`.

const VI = /[àáảãạăằắẳẵặâầấẩẫậđèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵ]/i;
const LETTER = /\p{L}/u;
/** Mẫu có từ chừng này chữ cố định trở lên thì tin được ngay. */
const SURE = 8;

interface Pattern {
  re: RegExp;
  to: string;
  /** Đoạn chữ cố định dài nhất: không có trong câu thì khỏi thử. */
  need: string;
  weight: number;
}

export class Translator {
  /** Câu tiếng Việt gặp mà chưa dịch được. */
  readonly missing = new Set<string>();
  private readonly whole = new Map<string, string>();
  /** Bản viết thường của mọi câu trọn vẹn (tên vũ khí giữa câu). */
  private readonly small = new Map<string, string>();
  private readonly patterns: Pattern[] = [];
  private readonly cache = new Map<string, string>();
  private readonly memo = new Map<string, string | null>();
  /** Cụm dài nhất có bao nhiêu chữ (giới hạn khi ghép). */
  private maxWords = 1;

  constructor(dict: Record<string, string>) {
    for (const [k0, to] of Object.entries(dict)) {
      const k = k0.replace(/\{n\}/g, "{}"), lit = k.split("{}");
      if (lit.length === 1) {
        this.whole.set(k, to);
        if (!this.small.has(k.toLowerCase())) this.small.set(k.toLowerCase(), to.toLowerCase());
        this.maxWords = Math.max(this.maxWords, k.split(/\s+/).length);
        continue;
      }
      // hai chỗ ghép dính nhau ("Màn {} {}{}"): chỗ trước lấy tới dấu ngăn đầu tiên
      const hole = (i: number): string => (i < lit.length - 2 && lit[i + 1] === "" ? "([^,·+(:]*)" : "([\\s\\S]*?)");
      const re = new RegExp(`^${lit.map((s, i) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + (i < lit.length - 1 ? hole(i) : "")).join("")}$`);
      this.patterns.push({ re, to, need: lit.reduce((a, b) => (b.length > a.length ? b : a)), weight: lit.join("").trim().length });
    }
    this.patterns.sort((a, b) => b.weight - a.weight);
  }

  /** Dịch một đoạn chữ, giữ nguyên khoảng trắng hai đầu. */
  tr(text: string): string {
    if (!LETTER.test(text)) return text;
    const hit = this.cache.get(text);
    if (hit !== undefined) return hit;
    const core = text.trim(), at = text.indexOf(core), clean = core.replace(/\s+/g, " ");
    let out = this.find(clean);
    if (out === null) {
      this.missing.add(core);
      out = this.partly(clean);
    }
    const r = out === null ? text : text.slice(0, at) + out + text.slice(at + core.length);
    if (this.cache.size > 4000) this.cache.clear();
    this.cache.set(text, r);
    return r;
  }

  private exact(s: string): string | undefined {
    const a = this.whole.get(s);
    if (a !== undefined) return a;
    // cùng câu mà viết hoa đầu câu, hoặc viết thường cả câu
    const c = s[0]!, low = c.toLowerCase(), b = c === low ? undefined : this.whole.get(low + s.slice(1));
    return b === undefined ? (s === s.toLowerCase() ? this.small.get(s) : undefined) : b[0]!.toUpperCase() + b.slice(1);
  }

  /** Dịch trọn câu; null nếu còn chữ tiếng Việt lạ. */
  private find(s: string): string | null {
    if (!s || !VI.test(s)) return this.whole.get(s) ?? (s ? this.loose(s) : "");
    const old = this.memo.get(s);
    if (old !== undefined) return old;
    this.memo.set(s, null); // chặn vòng lặp khi câu quay lại chính nó
    // mẫu nhiều chữ cố định chắc tay hơn, thử trước; mẫu ngắn ("Hạ {}") để sau khi thử cắt câu
    const r = this.exact(s) ?? this.byPattern(s, SURE, 1e9) ?? this.split(s) ?? this.byPattern(s, 0, SURE) ?? this.join(s);
    if (this.memo.size > 6000) this.memo.clear();
    this.memo.set(s, r);
    return r;
  }

  /** Chữ không dấu: chỉ dịch khi có sẵn trong bảng, còn lại (số, mã, tên riêng) để nguyên. */
  private loose(s: string): string {
    return this.exact(s) ?? this.byPattern(s, 0, 1e9) ?? s;
  }

  private byPattern(s: string, min: number, max: number): string | null {
    for (const P of this.patterns) {
      if (P.weight < min || P.weight >= max || !s.includes(P.need)) continue;
      const m = P.re.exec(s), got = m?.slice(1).map((h) => this.hole(h));
      if (got && got.every((h) => h !== null)) return this.fill(P.to, got as string[]);
    }
    return null;
  }

  /** Câu ghép từ hai câu ("Chất 6 rương: 2/6", "Mũi · góc 45°"): cắt ở dấu ngăn, hai phần đều phải dịch được. */
  private split(s: string): string | null {
    for (const sep of [" · ", ": ", ", ", ". ", "! ", " "])
      for (let i = s.indexOf(sep); i > 0; i = sep === " " ? -1 : s.indexOf(sep, i + 1)) {
        const a = this.find(s.slice(0, i).trim()), b = a === null ? null : this.find(s.slice(i + sep.length).trim());
        if (a !== null && b !== null) return a + sep + b;
      }
    return null;
  }

  /** Phần nằm trong chỗ ghép: số thì đổi dấu thập phân, chữ thì dịch tiếp; null nếu không dịch nổi. */
  private hole(h: string): string | null {
    const t = h.trim();
    if (/^[+-]?\d+,\d{1,2}$/.test(t)) return h.replace(",", ".");
    if (/^[+-]?\d{1,3}(\.\d{3})+$/.test(t)) return h.replace(/\./g, ",");
    const r = this.find(t), at = h.indexOf(t);
    return r === null ? null : h.slice(0, at) + r + h.slice(at + t.length);
  }

  /** Câu còn phần lạ (tên người chơi có dấu): dịch phần quen, giữ nguyên phần lạ. */
  private partly(s: string): string | null {
    for (const P of this.patterns) {
      const m = s.includes(P.need) && P.weight > 3 ? P.re.exec(s) : null;
      if (m) return this.fill(P.to, m.slice(1).map((h) => this.hole(h) ?? h));
    }
    return null;
  }

  private fill(to: string, got: string[]): string {
    let i = 0;
    const out = to.replace(/\{(\d?)\}/g, (_, k: string) => got[k ? Number(k) - 1 : i++] ?? "");
    // số nhiều theo con số đứng ngay trước
    return out.replace(/\{s\}/g, (_, at: number) => (/(?:^|\D)1\D*$/.test(out.slice(0, at)) ? "" : "s"));
  }

  /** Ghép từ các cụm đã biết, ưu tiên cụm dài. Còn một chữ tiếng Việt lạ thì thôi. */
  private join(s: string): string | null {
    const w = s.split(/(\s+|[·:,.!?()/+›]+)/).filter((x) => x !== "");
    let out = "", known = false;
    for (let i = 0; i < w.length; ) {
      let n = 0;
      for (let j = Math.min(w.length, i + this.maxWords * 2); j > i; j--) {
        const t = this.exact(w.slice(i, j).join(""));
        if (t === undefined) continue;
        out += t;
        n = j - i;
        known = true;
        break;
      }
      if (!n) {
        if (VI.test(w[i]!)) return null;
        out += w[i];
        n = 1;
      }
      i += n;
    }
    return known ? out : null;
  }
}
