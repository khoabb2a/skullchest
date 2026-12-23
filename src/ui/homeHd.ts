import type { GameView } from "../render/view";
import { keepIn } from "./maps";

// Trạm nhà nét cao: tranh là cảnh 3D thật, nút và bảng tên đặt theo hình chiếu của từng công trình.

let last = "";
/** Bảng tên đặt cạnh nhà thay vì trên nóc: -1 bên trái, 1 bên phải, 2 dưới chân (các nhà đứng sát nhau, bảng trên nóc sẽ che nhà phía sau). */
const SIDE: Record<string, number> = { vault: -1, tavern: -1, forge: 1, market: 1, lighthouse: 2 };

export function placeHome(view: GameView): void {
  const S = view.homeSpots(), key = `${innerWidth}x${innerHeight}|${Object.values(S).map((q) => `${Math.round(q.x)},${Math.round(q.y)},${Math.round(q.top)}`).join("|")}`;
  if (key === last) return;
  last = key;
  const box = document.getElementById("homeBlds")!, plates = [...box.querySelectorAll<HTMLElement>(".plate")];
  // vùng chạm quanh từng công trình; hai vùng lấn nhau thì chia đôi phần chung
  const Z = [...box.querySelectorAll<HTMLElement>(".bld")].flatMap((e) => {
    const q = S[e.dataset.b ?? ""];
    if (!q) return [];
    const w = Math.max(60, q.w), h = Math.max(54, q.y - q.top + 12);
    return [{ e, l: q.x - w / 2, r: q.x + w / 2, t: q.y + 12 - h, b: q.y + 12, x: q.x, y: (q.y + q.top) / 2 }];
  });
  for (let i = 0; i < Z.length; i++)
    for (let j = i + 1; j < Z.length; j++) {
      const a = Z[i]!, c = Z[j]!, ox = Math.min(a.r, c.r) - Math.max(a.l, c.l), oy = Math.min(a.b, c.b) - Math.max(a.t, c.t);
      if (ox <= 0 || oy <= 0) continue;
      if (Math.abs(a.x - c.x) / (a.r - a.l + c.r - c.l) > Math.abs(a.y - c.y) / (a.b - a.t + c.b - c.t)) {
        const [L, R] = a.x < c.x ? [a, c] : [c, a];
        L.r = R.l = (Math.max(a.l, c.l) + Math.min(a.r, c.r)) / 2;
      } else {
        const [T, B] = a.y < c.y ? [a, c] : [c, a];
        T.b = B.t = (Math.max(a.t, c.t) + Math.min(a.b, c.b)) / 2;
      }
    }
  for (const q of Z) Object.assign(q.e.style, { left: `${((q.l + q.r) / 2).toFixed(1)}px`, top: `${q.b.toFixed(1)}px`, width: `${(q.r - q.l).toFixed(1)}px`, height: `${(q.b - q.t).toFixed(1)}px`, aspectRatio: "auto" });
  // bảng tên trên nóc từng nhà; nhà đứng sát nhau thì đẩy bảng ra hai bên cho khỏi chồng
  const R = plates.flatMap((e) => {
    const q = S[e.dataset.p ?? ""], id = e.dataset.p!;
    if (!q) return [];
    const w = e.offsetWidth, h = e.offsetHeight, side = SIDE[id] ?? 0;
    if (side === 2) return [{ e, w, h, x: q.x, y: q.y + 12 + h / 2 }];
    return [{ e, w, h, x: q.x + side * (w / 2 + q.w * 0.36), y: side ? q.top + (q.y - q.top) * 0.42 : q.top - 4 - h / 2 }];
  });
  for (let n = 0; n < 30; n++)
    for (let i = 0; i < R.length; i++)
      for (let j = i + 1; j < R.length; j++) {
        const a = R[i]!, b = R[j]!, ox = (a.w + b.w) / 2 + 6 - Math.abs(a.x - b.x), oy = (a.h + b.h) / 2 + 5 - Math.abs(a.y - b.y);
        if (ox <= 0 || oy <= 0) continue;
        if (oy < ox) {
          const s = ((a.y <= b.y ? 1 : -1) * oy) / 2;
          a.y -= s;
          b.y += s;
        } else {
          const s = ((a.x <= b.x ? 1 : -1) * ox) / 2;
          a.x -= s;
          b.x += s;
        }
      }
  for (const { e, x, y, h } of R) Object.assign(e.style, { left: `${x.toFixed(1)}px`, top: `${(y + h / 2 - 6).toFixed(1)}px` });
  keepIn(plates, document.querySelectorAll("#homeO .topBar > *, #homeO .homeSide, #homeO .homeFoot, #hubQuest"));
}

/** Bảng tên nằm dưới điểm chạm: chạm vào tên nhà là mở nhà đó, dù bảng nằm đè lên vùng của nhà bên cạnh. */
export function plateAt(x: number, y: number): string | null {
  for (const e of document.querySelectorAll<HTMLElement>("#homeBlds .plate")) {
    const r = e.getBoundingClientRect();
    if (x >= r.left - 4 && x <= r.right + 4 && y >= r.top - 6 && y <= r.bottom + 6) return e.dataset.p ?? null;
  }
  return null;
}
