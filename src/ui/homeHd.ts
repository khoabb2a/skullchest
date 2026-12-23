import type { GameView } from "../render/view";
import { keepIn } from "./maps";

// Trạm nhà nét cao: tranh là cảnh 3D thật, nút và bảng tên đặt theo hình chiếu của từng công trình.

let last = "";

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
  for (const e of plates) {
    const q = S[e.dataset.p ?? ""];
    if (q) Object.assign(e.style, { left: `${q.x.toFixed(1)}px`, top: `${(q.top - 6).toFixed(1)}px` });
  }
  keepIn(plates, document.querySelectorAll("#homeO .topBar > *, #homeO .homeSide, #homeO .homeFoot, #hubQuest"));
}
