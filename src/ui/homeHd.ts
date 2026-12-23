import type { GameView } from "../render/view";
import { keepIn } from "./maps";

// Trạm nhà nét cao: tranh là cảnh 3D thật, nút và bảng tên đặt theo hình chiếu của từng công trình.

let last = "";
/** Bảng tên đặt cạnh nhà thay vì trên nóc: -1 bên trái, 1 bên phải (đầu lâu cao, lò rèn và chợ đứng sát nhau). */
const SIDE: Record<string, number> = { vault: -1, forge: 1, market: 1 };

export function placeHome(view: GameView): void {
  const S = view.homeSpots(), key = `${innerWidth}x${innerHeight}|${Object.values(S).map((q) => `${Math.round(q.x)},${Math.round(q.y)},${Math.round(q.top)}`).join("|")}`;
  if (key === last) return;
  last = key;
  const box = document.getElementById("homeBlds")!, plates = [...box.querySelectorAll<HTMLElement>(".plate")];
  for (const e of box.querySelectorAll<HTMLElement>(".bld")) {
    const q = S[e.dataset.b ?? ""];
    if (!q) continue;
    const w = Math.max(56, q.w), h = Math.max(50, q.y - q.top + 12);
    Object.assign(e.style, { left: `${q.x.toFixed(1)}px`, top: `${(q.y + 12).toFixed(1)}px`, width: `${w.toFixed(1)}px`, height: `${h.toFixed(1)}px`, aspectRatio: "auto" });
  }
  // bảng tên trên nóc từng nhà; nhà đứng sát nhau thì đẩy bảng ra hai bên cho khỏi chồng
  const R = plates.flatMap((e) => {
    const q = S[e.dataset.p ?? ""], id = e.dataset.p!;
    if (!q) return [];
    const w = e.offsetWidth, h = e.offsetHeight, side = SIDE[id] ?? 0;
    return [{ e, w, h, x: q.x + side * (w / 2 + q.w * 0.3), y: (side ? q.top + (q.y - q.top) * 0.35 : q.top - 4) - h / 2 }];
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
