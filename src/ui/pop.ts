import { $, bindActs, esc, ic } from "./kit";

// Cửa sổ chi tiết dùng chung (chạm vào tàu, vũ khí, trang bị, nhiệm vụ... mới hiện câu chữ) và luật chung cho mọi cửa sổ:
// bấm ra vùng ngoài, hoặc phím Esc, là đóng cửa sổ trên cùng.

export interface PopView {
  /** Tranh hoặc biểu tượng bên trái. */
  pic: string;
  title: string;
  /** Dòng nhỏ dưới tên: phẩm chất, vai trò, cấp. */
  sub?: string;
  /** Màu viền theo phẩm chất. */
  color?: string;
  body?: string;
  /** Hàng nút ở đáy. */
  foot?: string;
  cls?: string;
}

export interface PopSpec {
  /** Dựng lại mỗi khi hồ sơ đổi; trả về null là tự đóng. */
  view(): PopView | null;
  act?(act: string, id: string, value: string): void;
  /** Gắn thêm sau khi dựng (canvas tàu...). */
  mount?(card: HTMLElement): void;
  onClose?(): void;
}

const popHtml = (v: PopView): string =>
  `<button class="x" data-act="popClose" aria-label="Đóng">${ic("cross")}</button>
  <div class="popHead"${v.color ? ` style="--rc:${v.color}"` : ""}>${v.pic ? `<span class="popPic">${v.pic}</span>` : ""}<div><h3 id="popH">${esc(v.title)}</h3>${v.sub ? `<div class="popSub">${v.sub}</div>` : ""}</div></div>
  ${v.body ? `<div class="popBody">${v.body}</div>` : ""}${v.foot ? `<div class="popFoot">${v.foot}</div>` : ""}`;

class PopWindow {
  private spec: PopSpec | null = null;

  get isOpen(): boolean {
    return !!this.spec;
  }

  open(spec: PopSpec): void {
    this.spec = spec;
    const O = $("popO");
    O.hidden = true;
    this.refresh();
    if (!this.spec) return;
    // chạy lại chuyển động mở cửa sổ
    O.hidden = false;
  }

  /** Dựng lại nội dung theo hồ sơ mới (giữ cửa sổ đang mở). */
  refresh(): void {
    const S = this.spec;
    if (!S) return;
    const v = S.view();
    if (!v) return this.close();
    const card = $("popC");
    card.className = `card popC${v.cls ? ` ${v.cls}` : ""}`;
    card.innerHTML = popHtml(v);
    bindActs(card, (a, id, value) => (a === "popClose" ? this.close() : S.act?.(a, id, value)));
    S.mount?.(card);
  }

  close(): void {
    const S = this.spec;
    this.spec = null;
    $("popO").hidden = true;
    $("popC").innerHTML = "";
    S?.onClose?.();
  }
}

export const Pop = new PopWindow();

/** Cửa sổ chỉ để giải thích một biểu tượng: tên và một câu. */
export function explain(icon: string, title: string, text: string, sub = "", body = ""): void {
  Pop.open({ view: () => ({ pic: ic(icon), title, sub, body: `${text ? `<p>${esc(text)}</p>` : ""}${body}` }) });
}

// ---------------- bấm ra ngoài là đóng ----------------

export interface Win {
  /** Id khung (ẩn hiện bằng thuộc tính hidden). */
  id: string;
  /** Phần được coi là "trong cửa sổ" (mặc định chính khung đó). */
  card?: string;
  close(): void;
  /** Mili giây đầu sau khi mở chưa nhận bấm ra ngoài: chạm đúp vào một món không mở rồi đóng ngay; trong trận tay còn đang bấm nút. */
  guard?: number;
  /** Bấm trúng các phần này thì để chúng tự xử lý, không đóng (nút màn kế bên trên bản đồ...). */
  pass?: string;
}

const shownAt = new Map<string, number>();
let wins: Win[] = [];

/** Cửa sổ trên cùng đang thấy (kể cả khung cha phải đang hiện). */
const top = (): Win | undefined => wins.find((w) => !$(w.id).closest("[hidden]"));

/** Khai báo các cửa sổ, cái nằm trên đứng trước. Chỉ gọi một lần khi mở game. */
export function dismissable(list: Win[]): void {
  wins = list;
  const mo = new MutationObserver((ms) => {
    for (const m of ms) {
      const el = m.target as HTMLElement;
      if (!el.hidden) shownAt.set(el.id, performance.now());
    }
  });
  for (const w of list) mo.observe($(w.id), { attributes: true, attributeFilter: ["hidden"] });

  const outside = (w: Win, t: EventTarget | null): boolean => {
    const box = $(w.id), inside = w.card ? box.querySelector(w.card) : box;
    return t instanceof Node && !!inside && !inside.contains(t);
  };
  // chỉ đóng khi cả lúc nhấn lẫn lúc nhả đều ở ngoài: kéo từ trong ra ngoài không làm mất cửa sổ
  let press: Win | null = null, late = 0;
  document.addEventListener(
    "pointerdown",
    (e) => {
      clearTimeout(late);
      const w = top();
      press = w && outside(w, e.target) && performance.now() - (shownAt.get(w.id) ?? 0) >= (w.guard ?? 220) ? w : null;
    },
    true,
  );
  // Safari trên iPhone có lúc không phát "click" khi chạm vào chỗ trống: nhả tay 0,3 giây mà chưa thấy click thì tự đóng
  document.addEventListener(
    "pointerup",
    (e) => {
      const w = press;
      if (!w || !outside(w, e.target) || (w.pass && (e.target as Element).closest?.(w.pass))) return;
      late = window.setTimeout(() => {
        if (press !== w) return;
        press = null;
        if (top() === w) w.close();
      }, 300);
    },
    true,
  );
  document.addEventListener("pointercancel", () => (press = null), true);
  document.addEventListener(
    "click",
    (e) => {
      clearTimeout(late);
      const w = press;
      press = null;
      if (!w || top() !== w || !outside(w, e.target)) return;
      if (w.pass && (e.target as Element).closest?.(w.pass)) return;
      e.stopPropagation();
      e.preventDefault();
      w.close();
    },
    true,
  );
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    const w = top();
    if (!w) return;
    e.stopImmediatePropagation();
    w.close();
  });
}
